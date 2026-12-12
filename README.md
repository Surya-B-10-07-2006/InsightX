# InsightX

## 1. Description

InsightX is a prototype that accepts a public GitHub repository URL, fetches repository metadata and a sample of source files, runs static analysis, computes quality, security, and architecture scores, and presents the results in a dashboard with PDF export. It does not execute repository code.

## 2. Features

- Analyze GitHub repository metadata, sampled source files, commits, pull requests, issues, CI status, and dependency SBOM data.
- Run polyglot static analysis. Python files use AST parsing; other supported languages use pattern-based analysis.
- Detect selected source-code security patterns and redact selected secret patterns.
- Build import-based architecture and dependency graphs and calculate graph metrics.
- Calculate a composite quality score from maintainability, complexity, architecture, security, and reliability signals.
- Compare declared packages with source imports and check a small local CVE lookup.
- Generate heuristic SOC 2 evidence reports.
- Assess package licenses using a local license-risk table.
- Estimate AI provenance from commit-message and file-metadata heuristics.
- Export the dashboard report as a PDF.

## 3. Important limitations

- The ML models are trained on generated benchmark data, not real historical repository outcomes. Their predictions are experimental.
- Model performance metrics are displayed as “Not measured” unless a validation result is computed.
- AI-provenance attribution is heuristic. It uses commit-message markers and file metadata; some governance fields also use default estimates. It is not proof of authorship.
- CVE and license signals use small static lookups. The app does not query a live vulnerability feed.
- Groq is used to generate executive explanations. The code does not currently invoke its rule-based output builder when Groq is unavailable; the explanation path raises an error if no usable key is configured. Do not rely on a fallback.
- SOC 2 output is generated from code and repository signals. It is not an audit or compliance attestation.

## 4. Tech stack

| Area | Technologies |
|---|---|
| Backend | Python, FastAPI, Pydantic, Uvicorn |
| Analysis | scikit-learn, SHAP, NumPy, SciPy, NetworkX |
| Integrations | httpx, GitHub REST API, optional Groq API |
| Persistence | MongoDB through Motor; JSON-file fallback when MongoDB is unavailable |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Axios, Recharts, Framer Motion |
| PDF export | jsPDF |

## 5. Project structure

```text
InsightX/
├── backend/   FastAPI application, routers, analysis services, and tests
├── frontend/  React and TypeScript application
└── scripts/   Root development launcher
```

The local `node_modules/` dependency directory and `.pytest_cache/` test cache are ignored by Git.

## 6. Setup

### Prerequisites

- Python 3.12 is the runtime used for the current test run. The repository does not declare a minimum Python version.
- Node.js 18.x or 20+ and npm (the installed Vite version declares these Node engine ranges).
- MongoDB is optional. When it cannot connect, the backend uses JSON files under `backend/data_store/`.

### Clone and install

```bash
git clone https://github.com/Surya-B-10-07-2006/InsightX.git
cd InsightX
python -m pip install -r backend/requirements.txt
npm install --prefix frontend
```

Copy `.env.example` to `.env` and replace the placeholders as needed. Do not commit `.env`.

Generate a Fernet key with:

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Set the generated value as `ENCRYPTION_KEY`. Keep it stable and backed up securely. Losing it makes encrypted integration credentials unrecoverable.

### Environment variables

“Default” below is the backend configuration default unless the cell says “example value.” Empty means the code default is an empty string.

| Name | Required? | Default | Purpose |
|---|---|---|---|
| `PORT` | Optional | `8000` | Backend listening port. |
| `MONGODB_URL` | Optional | `mongodb://localhost:27017/insightx` | MongoDB connection; local JSON persistence is used if unavailable. |
| `JWT_SECRET` | Optional | Empty | Used by legacy JWT helper functions; current API authentication uses sessions. |
| `ALGORITHM` | Optional | `HS256` | Algorithm for the legacy JWT helper functions. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Optional | `30` | Expiration for legacy access-token helper output. |
| `SESSION_IDLE_TIMEOUT_MINUTES` | Optional | `30` | Session idle timeout and cookie lifetime. |
| `SESSION_ABSOLUTE_TIMEOUT_HOURS` | Optional | `8` | Maximum session lifetime. |
| `DEMO_MODE` | Optional | `false` | Enables creation of the `demo_proj` sample project. Demo results are labeled in the UI. |
| `COOKIE_SECURE` | Optional | `true` | Set to `false` only for local HTTP development; use `true` in production. |
| `CORS_ORIGINS` | Optional | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174` | Comma-separated allowed browser origins. `.env.example` contains the first two local origins. |
| `GROQ_API_KEY` | Optional at startup; needed for Groq explanations | Empty | Global Groq API key; a per-user key can also be saved in Settings. |
| `GROQ_MODEL_EXECUTIVE` | Optional | `openai/gpt-oss-120b` | Groq model used for executive decisions. |
| `GROQ_MODEL_LIGHTWEIGHT` | Optional | `openai/gpt-oss-20b` | Secondary Groq model configuration. |
| `GROQ_MAX_TOKENS` | Optional | `4096` | Maximum configured Groq response tokens. |
| `GITHUB_TOKEN` | Optional | Empty | Raw GitHub token for private repositories or higher API limits. Public repositories are accessed anonymously. |
| `GITHUB_CLIENT_ID` | Optional | Empty | Present in configuration but not used by current routes. |
| `GITHUB_CLIENT_SECRET` | Optional | Empty | Present in configuration but not used by current routes. |
| `PBKDF2_SALT` | Optional | Empty | Salt used by the PBKDF2 password-hash fallback. |
| `UVICORN_RELOAD` | Optional | `false` | Enables Uvicorn reload when running `backend/main.py` directly. The root launcher disables it. |
| `BACKEND_URL` | Optional | `http://127.0.0.1:8000` | Backend target used by the Vite development proxy. |
| `ENCRYPTION_KEY` | Required to save or read stored integration credentials | Empty | Fernet key for per-user Groq and GitHub credentials. |

For `COOKIE_SECURE`, use `false` only on local HTTP. Set `CORS_ORIGINS` to the exact comma-separated frontend origins used in your deployment. `DEMO_MODE` is off by default; when enabled, it permits the sample project and the UI labels its results as demo data.

The backend loads `GITHUB_TOKEN` from the root `.env` file or the process environment. Set it to the raw token value (do not include a `Bearer ` prefix), then restart the backend. A fine-grained token for a private repository needs repository access with **Metadata: read-only** and **Contents: read-only**; save user-specific tokens in Settings instead, where they are encrypted with `ENCRYPTION_KEY`. Invalid configured tokens are ignored for public repositories after GitHub rejects them, but private repositories require a valid token. Never commit `.env` or paste tokens into logs or issue reports.

## 7. Running the app

From the repository root, run the command defined by the root package script:

```bash
npm run dev
```

The launcher starts the backend on port `8000`, waits for it to respond, and then starts Vite on port `5173`.

- Frontend: `http://localhost:5173`
- Backend: `http://127.0.0.1:8000`

## 8. Using the app

1. Open `/auth`, create an account, and log in.
2. Open `/analyze` and enter a public GitHub URL or `owner/repo`.
3. If repository access requires authentication, provide a GitHub token in the request field or save one in Settings.
4. Start the analysis. When it completes, open the pipeline timeline at `/ml-running` or go directly to the dashboard at `/dashboard`.
5. On the dashboard, use the PDF export control to download the report.
6. Optionally save a GitHub token and a Groq key in Settings. Set `ENCRYPTION_KEY` before saving either credential.

## 9. Existing users: migrating stored credentials

Existing user records may contain plaintext `groq_api_key` or `github_token` values. After deploying the encryption change, each user must re-enter and save both credentials in Settings. The settings route writes the Fernet-encrypted values to `groq_api_key_encrypted` and `github_token_encrypted`, and sets the corresponding old plaintext field to `null` when that credential is submitted.

There is no migration script. Re-saving is the migration step. Ensure both credentials are submitted: saving only one clears only that credential’s old plaintext field. Set a valid `ENCRYPTION_KEY` first. Do not copy existing plaintext values into logs or documentation.

## 10. API overview

All paths below are registered by the FastAPI routers.

| Group | Method | Path |
|---|---|---|
| Auth | `POST` | `/api/auth/signup` |
| Auth | `POST` | `/api/auth/login` |
| Auth | `POST` | `/api/auth/boot` |
| Auth | `POST` | `/api/auth/logout` |
| Auth | `GET` | `/api/auth/me` |
| Auth | `PUT` | `/api/auth/settings` |
| GitHub | `POST` | `/api/github/analyze` |
| ML | `POST` | `/api/ml/run/{project_id}` |
| ML | `GET` | `/api/ml/status/{project_id}` |
| ML | `GET` | `/api/ml/dashboard/{project_id}` |
| ML | `GET` | `/api/ml/history` |
| Compliance | `GET` | `/api/compliance/soc2/{project_id}` |
| Compliance | `GET` | `/api/compliance/predictive/{project_id}` |
| Compliance | `GET` | `/api/compliance/license/{project_id}` |
| Collaboration | `POST` | `/api/collaboration/comment` |
| Collaboration | `GET` | `/api/collaboration/comments/{project_id}` |
| Collaboration | `POST` | `/api/collaboration/approve` |
| Collaboration | `GET` | `/api/collaboration/approvals/{project_id}` |
| Provenance | `GET` | `/api/provenance/sbom/{project_id}` |
| Provenance | `GET` | `/api/provenance/{project_id}` |

## 11. Testing

Run each command from the repository root:

```bash
cd backend && pytest -q
```

```bash
cd frontend && npx vitest run
```

```bash
cd frontend && npx tsc --noEmit
```

The current backend test run reports 21 passed and one failure: `test_e2e.py::test_database_and_auth` fails because pytest does not run that async test natively (`async def functions are not natively supported`). The frontend test command passed 29 tests, and the TypeScript check exited successfully in the current environment.

## 12. Security notes

- Session credentials use HTTP-only cookies; the `Secure` flag is controlled by `COOKIE_SECURE`.
- Authenticated mutating requests use the `X-CSRF-Token` header. Boot and logout validate it when a session cookie exists.
- Per-user Groq and GitHub credentials are encrypted with Fernet before storage. The API returns configured flags, not full credential values.
- Keep `.env` local and never commit it.

## 13. Known gaps and roadmap

- Train and validate models on real labeled outcomes, for example labels derived from commit history using an SZZ-style method.
- Replace the fixed CVE lookup with a maintained vulnerability feed and expand license-data coverage.
- Add organization-level roles and access controls.
- Add production-grade key rotation and managed secret storage, and assess encryption needs for persisted data beyond the integration-token fields.
- Replace heuristic AI-provenance estimates with verifiable evidence.
- Implement and test a rule-based explanation fallback for unavailable Groq service.

## 14. License

License: not yet specified.
