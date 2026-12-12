import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PORT: int = 8000
    MONGODB_URL: str = "mongodb://localhost:27017/insightx"
    JWT_SECRET: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    SESSION_IDLE_TIMEOUT_MINUTES: int = 30
    SESSION_ABSOLUTE_TIMEOUT_HOURS: int = 8
    DEMO_MODE: bool = False
    COOKIE_SECURE: bool = True
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"

    GROQ_API_KEY: str = ""
    GROQ_MODEL_EXECUTIVE: str = "openai/gpt-oss-120b"
    GROQ_MODEL_LIGHTWEIGHT: str = "openai/gpt-oss-20b"
    GROQ_MAX_TOKENS: int = 4096

    # GitHub integration
    GITHUB_TOKEN: str = ""
    GITHUB_CLIENT_ID: str = ""
    GITHUB_CLIENT_SECRET: str = ""
    ENCRYPTION_KEY: str = ""

    PBKDF2_SALT: str = ""

    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()
