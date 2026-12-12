import uuid
import hashlib
import secrets
import time
from datetime import datetime, timezone, timedelta
from typing import Dict, Tuple
from fastapi import APIRouter, HTTPException, Depends, Header, Request, Response
from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from database import db_manager
from config import settings
from security import SecretEncryptionError, encrypt_secret, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

class SignupRequest(BaseModel):
    name: str = Field(..., min_length=2)
    email: EmailStr
    password: str = Field(..., min_length=8)

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class SettingsUpdateRequest(BaseModel):
    groq_api_key: Optional[str] = None
    github_token: Optional[str] = None

SESSION_COOKIE = "insightx_session"
CSRF_HEADER = "X-CSRF-Token"
_login_attempts: Dict[str, Tuple[int, float]] = {}
_MAX_LOGIN_ATTEMPTS = 5
_LOGIN_WINDOW_SECONDS = 15 * 60


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _client_key(request: Request, email: str) -> str:
    address = request.client.host if request.client else "unknown"
    return f"{address}:{email.lower()}"


def _check_login_rate_limit(request: Request, email: str) -> None:
    key = _client_key(request, email)
    attempts, window_start = _login_attempts.get(key, (0, time.monotonic()))
    now = time.monotonic()
    if now - window_start >= _LOGIN_WINDOW_SECONDS:
        _login_attempts.pop(key, None)
        return
    if attempts >= _MAX_LOGIN_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Too many login attempts. Try again later.", headers={"Retry-After": "900"})


def _record_failed_login(request: Request, email: str) -> None:
    key = _client_key(request, email)
    attempts, window_start = _login_attempts.get(key, (0, time.monotonic()))
    if time.monotonic() - window_start >= _LOGIN_WINDOW_SECONDS:
        attempts, window_start = 0, time.monotonic()
    _login_attempts[key] = (attempts + 1, window_start)


def _clear_login_rate_limit(request: Request, email: str) -> None:
    _login_attempts.pop(_client_key(request, email), None)


async def _create_session(user_id: str) -> Tuple[str, str]:
    session_token = secrets.token_urlsafe(48)
    csrf_token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    sessions = db_manager.get_collection("sessions")
    await sessions.insert_one({
        "id": str(uuid.uuid4()),
        "token_hash": _token_hash(session_token),
        "user_id": user_id,
        "csrf_token": csrf_token,
        "created_at": now.isoformat(),
        "last_activity": now.isoformat(),
        "expires_at": (now + timedelta(hours=settings.SESSION_ABSOLUTE_TIMEOUT_HOURS)).isoformat(),
    })
    return session_token, csrf_token


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE, token, httponly=True, secure=settings.COOKIE_SECURE,
        samesite="lax", max_age=settings.SESSION_IDLE_TIMEOUT_MINUTES * 60, path="/"
    )


async def _get_session(request: Request) -> dict:
    token = request.cookies.get(SESSION_COOKIE)
    sessions = db_manager.get_collection("sessions")
    session = await sessions.find_one({"token_hash": _token_hash(token)}) if token else None
    now = datetime.now(timezone.utc)
    if not session:
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        last_activity = datetime.fromisoformat(session["last_activity"])
        expires_at = datetime.fromisoformat(session["expires_at"])
        if last_activity.tzinfo is None:
            last_activity = last_activity.replace(tzinfo=timezone.utc)
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
    except (KeyError, ValueError):
        await sessions.delete_one({"token_hash": session["token_hash"]})
        raise HTTPException(status_code=401, detail="Authentication required")
    if now >= expires_at or now - last_activity > timedelta(minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES):
        await sessions.delete_one({"token_hash": session["token_hash"]})
        raise HTTPException(status_code=401, detail="Session expired")
    await sessions.update_one({"token_hash": session["token_hash"]}, {"$set": {"last_activity": now.isoformat()}})
    return session


async def get_current_user_id(
    request: Request,
    csrf_token: Optional[str] = Header(None, alias=CSRF_HEADER),
) -> str:
    session = await _get_session(request)
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        _validate_csrf_token(csrf_token, session)
    return session["user_id"]


def _validate_csrf_token(csrf_token: Optional[str], session: dict) -> None:
    if not csrf_token or not secrets.compare_digest(csrf_token, session["csrf_token"]):
        raise HTTPException(status_code=403, detail="CSRF validation failed")


async def _validate_optional_session_csrf(
    request: Request,
    csrf_token: Optional[str],
) -> None:
    if request.cookies.get(SESSION_COOKIE):
        session = await _get_session(request)
        _validate_csrf_token(csrf_token, session)


async def require_project_owner(project_id: str, user_id: str) -> None:
    projects = db_manager.get_collection("projects")
    project = await projects.find_one({"id": project_id, "user_id": user_id})
    if project:
        return
    predictions = db_manager.get_collection("predictions")
    prediction = await predictions.find_one({"project_id": project_id, "user_id": user_id})
    if not prediction:
        raise HTTPException(status_code=404, detail="Project not found.")

@router.post("/signup")
async def signup(req: SignupRequest, response: Response):
    users_col = db_manager.get_collection("users")
    existing = await users_col.find_one({"email": req.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="User with this email already exists")

    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "_id": user_id,
        "name": req.name,
        "email": req.email.lower(),
        "password_hash": hash_password(req.password),
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    await users_col.insert_one(user_doc)
    token, csrf_token = await _create_session(user_id)
    _set_session_cookie(response, token)

    return {
        "csrf_token": csrf_token,
        "user": {
            "id": user_id,
            "name": req.name,
            "email": req.email.lower()
        }
    }

@router.post("/login")
async def login(req: LoginRequest, request: Request, response: Response):
    _check_login_rate_limit(request, req.email)
    users_col = db_manager.get_collection("users")
    user = await users_col.find_one({"email": req.email.lower()})
    if not user or not verify_password(req.password, user["password_hash"]):
        _record_failed_login(request, req.email)
        raise HTTPException(status_code=401, detail="Invalid email or password credentials")

    _clear_login_rate_limit(request, req.email)
    token, csrf_token = await _create_session(user["id"])
    _set_session_cookie(response, token)

    return {
        "csrf_token": csrf_token,
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"]
        }
    }


@router.post("/boot")
async def reset_previous_session(
    request: Request,
    response: Response,
    csrf_token: Optional[str] = Header(None, alias=CSRF_HEADER),
):
    await _validate_optional_session_csrf(request, csrf_token)
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        await db_manager.get_collection("sessions").delete_one({"token_hash": _token_hash(token)})
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"authenticated": False}


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    csrf_token: Optional[str] = Header(None, alias=CSRF_HEADER),
):
    await _validate_optional_session_csrf(request, csrf_token)
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        await db_manager.get_collection("sessions").delete_one({"token_hash": _token_hash(token)})
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"authenticated": False}

@router.get("/me")
async def get_me(user_id: str = Depends(get_current_user_id)):
    users_col = db_manager.get_collection("users")
    user = await users_col.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"]
    }

@router.put("/settings")
async def update_settings(req: SettingsUpdateRequest, user_id: str = Depends(get_current_user_id)):
    users_col = db_manager.get_collection("users")
    update_data = {}
    if req.groq_api_key is not None:
        try:
            update_data["groq_api_key_encrypted"] = encrypt_secret(req.groq_api_key)
        except SecretEncryptionError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        update_data["groq_api_key"] = None
    if req.github_token is not None:
        try:
            update_data["github_token_encrypted"] = encrypt_secret(req.github_token)
        except SecretEncryptionError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        update_data["github_token"] = None

    if update_data:
        await users_col.update_one({"id": user_id}, {"$set": update_data})

    updated_user = await users_col.find_one({"id": user_id})
    return {
        "message": "Settings updated successfully",
        "user": {
            "id": updated_user["id"],
            "name": updated_user["name"],
            "email": updated_user["email"],
            "groq_api_key_is_set": bool(updated_user.get("groq_api_key_encrypted")),
            "github_token_is_set": bool(updated_user.get("github_token_encrypted")),
        }
    }
