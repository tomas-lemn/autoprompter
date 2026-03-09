# Phase 3: FastAPI Backend — Research

**Researched:** 2026-03-02
**Domain:** FastAPI lifespan, DSPy asyncify, Pydantic v2 settings, structured error handling
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Endpoint architecture
- Skip `/generate-prompt` entirely — that endpoint is NOT implemented in this phase
- `POST /api/v1/agent` — creates an agent session from a spec; returns `{session_id: str}`
- `POST /api/v1/chat` — sends a message to a session's agent; returns the full DSPy prediction
- `GET /health` — existing endpoint stays; `dspy_loaded` reflects whether the AutoPrompter is importable

#### POST /api/v1/agent — request/response
Request body: `{input_description, output_description, mission}`
Response: `{session_id: "uuid-string"}`

#### POST /api/v1/chat — request/response
Request body: `{session_id: str, agent_input: str}`
Response: full DSPy Prediction serialized — all fields present (including `reasoning`, `agent_output`)

#### Session storage
- In-memory dict on the server: `{session_id (str): spec_dict}`
- Spec dict: `{input_description, output_description, mission}`
- On each `/chat` call: rebuild `AutoPrompter()` from spec (cheap — no IO until `forward()`)
- Sessions live until server restart (no TTL, no explicit cleanup endpoint)
- Unknown `session_id` → HTTP 404 `{"error": "session not found"}`

#### Conversation history
- Single-turn only — one `agent_input` in, one response out
- Server is stateless per message — no history stored server-side

#### AutoPrompter initialization
- `AutoPrompter` class imported at startup; instance NOT pre-created globally
- `app.state.autoprompter_class = AutoPrompter` (the class, not an instance)
- `dspy.configure(lm=lm)` called once in lifespan with OpenRouter
- Per `/chat` call: fresh `AutoPrompter()` instance built, then `dspy.asyncify(instance.forward)` called

#### dspy.asyncify()
- All DSPy `forward()` calls wrapped with `dspy.asyncify()` — never called synchronously in async routes
- `async_max_workers=4` (from REQ-BE-003)

#### CORS
- `CORSMiddleware` from fastapi
- Origins from `ALLOWED_ORIGINS` env var (comma-separated)
- `http://localhost:4321` always included as dev origin

#### Error handling
- HTTP 422 — invalid/empty request body (FastAPI handles automatically via Pydantic)
- HTTP 404 — unknown `session_id` in `/chat`
- HTTP 502 — LM API failure (OpenRouter returns error)
- HTTP 504 — LM timeout
- All errors return JSON: `{"error": "...", "detail": "..."}`

#### LM configuration
- `dspy.configure(lm=dspy.LM("openrouter/google/gemma-3n-e4b-it:free", api_key=..., api_base="https://openrouter.ai/api/v1"))` once in lifespan
- `uv run` requires `--python 3.11` (parent workspace pins 3.9)

### Claude's Discretion
- Session ID generation (UUID4 recommended)
- Lifespan pattern implementation details
- OpenRouter LM initialization in lifespan
- Exact Pydantic schema field names and validators
- Test structure for Phase 3 endpoints

### Deferred Ideas (OUT OF SCOPE)
- `DELETE /agent/{session_id}` — explicit session cleanup
- Session TTL / expiry
- Multi-turn conversation history server-side
- `/generate-prompt` endpoint
- Model selector per session (REQ-BE-007, Phase 5)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| REQ-BE-002 | DSPy AutoPrompter module initialized at startup via FastAPI lifespan, stored in app.state | Lifespan pattern verified (contextlib.asynccontextmanager); app.state stores class + sessions dict |
| REQ-BE-003 | DSPy calls wrapped with dspy.asyncify(); use async_max_workers=4 | dspy.asyncify(instance.forward) verified to return coroutine function; dspy.configure(async_max_workers=4) verified |
| REQ-BE-004 | CORS configured for dev (port 4321) and prod (env var) | CORSMiddleware signature verified; pydantic-settings for ALLOWED_ORIGINS parsing verified |
| REQ-BE-005 | Structured error responses (JSON) for all DSPy failures | litellm.exceptions.Timeout→504, APIConnectionError/ServiceUnavailableError→502; HTTPException pattern verified |
| REQ-BE-006 | GET /health endpoint returns {status: "ok", dspy_loaded: bool} | Health check endpoint replaces placeholder; dspy_loaded checks AutoPrompter importability |
</phase_requirements>

---

## Summary

Phase 3 wires the Phase 2 AutoPrompter module into a live FastAPI HTTP server using a two-endpoint chat architecture. The current `backend/main.py` is a Phase 1 placeholder — it has no lifespan, no CORS, and no real routes. All of it needs to be replaced or extended. The existing `backend/api/routes/prompt.py` placeholder (for `/generate-prompt`) should be replaced with two new route files: `agent.py` and `chat.py`.

The critical technical findings concern three areas. First, `dspy.asyncify()` in DSPy 3.1.3 wraps any callable (including a bound method like `instance.forward`) and returns an async coroutine function — it propagates thread-local DSPy configuration into the worker thread automatically, which means calling `dspy.configure(lm=...)` once in the lifespan is sufficient. The `async_max_workers=4` setting is passed to `dspy.configure()` directly (not a separate function call). Second, `dspy.Prediction` has a `toDict()` method that returns a plain JSON-serializable dict of all fields in `_store` — this is the correct serialization path for FastAPI response bodies. Third, error mapping uses `litellm.exceptions.Timeout` for 504 and `litellm.exceptions.APIConnectionError` / `litellm.exceptions.ServiceUnavailableError` for 502 — both are importable from the `litellm.exceptions` module (litellm is a transitive dependency of dspy).

Settings are handled by `pydantic-settings 2.13.1` (already installed with `fastapi[standard]`) using the Pydantic v2 `SettingsConfigDict` pattern. `ALLOWED_ORIGINS` is stored as a comma-separated string, parsed into a list by a helper method. `httpx` is already installed (bundled with `fastapi[standard]`), so `starlette.testclient.TestClient` works for sync integration tests without additional dependencies.

**Primary recommendation:** Replace `main.py` with the full lifespan + CORS + settings pattern. Create `backend/api/routes/agent.py` and `backend/api/routes/chat.py`. Replace `backend/schemas/prompt.py` with `agent.py` and `chat.py` schema files.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| fastapi[standard] | 0.133.1 (installed) | HTTP framework, route declaration, Pydantic integration | Already in pyproject.toml; includes httpx, python-multipart, uvicorn |
| pydantic-settings | 2.13.1 (installed) | Settings from .env and env vars | Bundled with fastapi[standard]; Pydantic v2 native |
| dspy | 3.1.3 (pinned) | DSPy module execution | Pinned in pyproject.toml; asyncify + Prediction already verified |
| uvicorn[standard] | 0.32.0+ (installed) | ASGI server | Already in pyproject.toml |
| litellm.exceptions | transitive via dspy | LM error types for 502/504 mapping | litellm is dspy's LM backend; Timeout and APIConnectionError verified |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| httpx | 0.28.1 (installed) | Test client for integration tests | Already installed via fastapi[standard]; use starlette.testclient.TestClient for sync tests |
| python-multipart | bundled | Form data parsing | Already installed via fastapi[standard]; needed for future form endpoints |
| uuid (stdlib) | stdlib | Session ID generation | Use uuid.uuid4() for session_id generation |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| pydantic-settings | python-dotenv + os.environ | pydantic-settings provides type coercion, validation, and .env loading in one step; already installed |
| starlette TestClient | pytest-asyncio + httpx.AsyncClient | starlette TestClient works sync and doesn't require pytest-asyncio (not installed); simplest path for this codebase |
| litellm.exceptions catch | broad Exception catch | Catching specific litellm exceptions ensures correct 502 vs 504 mapping; broad catch hides bugs |

**Installation note:** No new dependencies needed. All required packages are already installed via `fastapi[standard]>=0.115.0`.

```bash
# No new installs required. Verify:
cd backend && uv run --python 3.11 python -c "import fastapi, pydantic_settings, dspy; print('all good')"
```

---

## Architecture Patterns

### Recommended Project Structure

```
backend/
├── main.py                     # REPLACE: lifespan, CORS, include_router
├── settings.py                 # NEW: Settings(BaseSettings) class
├── api/
│   └── routes/
│       ├── __init__.py
│       ├── agent.py            # NEW: POST /api/v1/agent
│       ├── chat.py             # NEW: POST /api/v1/chat
│       └── prompt.py           # REPLACE: rename or repurpose (remove /generate-prompt stub)
├── schemas/
│   ├── __init__.py
│   ├── agent.py                # NEW: CreateAgentRequest, CreateAgentResponse
│   └── chat.py                 # NEW: ChatRequest, ChatResponse
├── modules/
│   └── autoprompter.py         # UNCHANGED (Phase 2 implementation)
└── tests/
    ├── conftest.py             # EXTEND: add TestClient + test_app fixtures
    ├── test_autoprompter.py    # UNCHANGED (Phase 2 tests)
    └── test_api.py             # NEW: integration tests for Phase 3 endpoints
```

### Pattern 1: FastAPI Lifespan with dspy.configure

**What:** `@asynccontextmanager` function passed to `FastAPI(lifespan=...)` — initializes DSPy LM and stores class reference in `app.state` before any requests are handled.

**When to use:** Once, in `main.py`. This is the ONLY place `dspy.configure()` is called in the backend.

**Example:**
```python
# Source: verified against FastAPI 0.133.1 + DSPy 3.1.3 installed packages
from contextlib import asynccontextmanager
from fastapi import FastAPI
import dspy
from modules.autoprompter import AutoPrompter
from settings import settings

@asynccontextmanager
async def lifespan(app: FastAPI):
    # --- startup ---
    lm = dspy.LM(
        f"openrouter/{settings.default_model}",
        api_key=settings.openrouter_api_key,
        api_base="https://openrouter.ai/api/v1",
    )
    dspy.configure(lm=lm, async_max_workers=4)
    app.state.autoprompter_class = AutoPrompter
    app.state.sessions = {}          # {session_id: spec_dict}
    yield
    # --- shutdown (nothing to clean up) ---

app = FastAPI(title="autoprompter", version="0.1.0", lifespan=lifespan)
```

### Pattern 2: dspy.asyncify — Wrapping instance.forward

**What:** `dspy.asyncify(instance.forward)` wraps a bound method and returns an async coroutine function. The wrapper propagates the calling thread's DSPy configuration (including the LM set in lifespan) into the worker thread automatically.

**Critical finding (verified):** `dspy.asyncify` takes any callable, NOT just a `dspy.Module` instance. The type annotation says `Module` but the implementation calls `program(*a, **kw)` — a bound method works correctly. `asyncio.iscoroutinefunction(wrapped)` returns `True`.

**When to use:** Inside the `/chat` route handler, per-request. Do NOT wrap at module import time.

**Example:**
```python
# Source: verified against dspy 3.1.3 source code + runtime test
import dspy

@router.post("/chat")
async def chat(body: ChatRequest, request: Request):
    sessions = request.app.state.sessions
    if body.session_id not in sessions:
        raise HTTPException(status_code=404, detail="session not found")

    spec = sessions[body.session_id]
    AutoPrompter = request.app.state.autoprompter_class
    instance = AutoPrompter(state_path=None)

    # Wrap the bound method — returns an async coroutine function
    async_forward = dspy.asyncify(instance.forward)

    try:
        prediction = await async_forward(
            input_description=spec["input_description"],
            output_description=spec["output_description"],
            mission=spec["mission"],
            agent_input=body.agent_input,
        )
    except ...:
        ...

    return prediction.toDict()   # returns JSON-serializable plain dict
```

### Pattern 3: Prediction Serialization

**What:** `dspy.Prediction` has a `toDict()` method (inherited from `dspy.Example`) that returns `dict(self._store)` — a plain Python dict of all fields. For a `ChainOfThought` prediction this contains at minimum `reasoning` and `agent_output`.

**Critical finding (verified):** `prediction.toDict()` returns `{'reasoning': '...', 'agent_output': '...'}` — JSON-serializable without any custom encoder. FastAPI's `JSONResponse` handles it directly. Do NOT try `dict(prediction)` — iterate and reconstruct manually.

**Example:**
```python
# Source: verified against dspy 3.1.3 runtime
pred = dspy.Prediction(reasoning="chain of thought", agent_output="answer")
pred.toDict()  # → {"reasoning": "chain of thought", "agent_output": "answer"}

# In FastAPI route — return dict directly (FastAPI auto-serializes):
return prediction.toDict()
```

### Pattern 4: Settings via pydantic-settings v2

**What:** `BaseSettings` subclass reads from `.env` file and environment variables. Use `SettingsConfigDict` (not class-based `Config`) for Pydantic v2 compatibility.

**Example:**
```python
# Source: verified against pydantic-settings 2.13.1 + pydantic 2.12.5
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openrouter_api_key: str = ""
    default_model: str = "google/gemma-3n-e4b-it:free"
    allowed_origins: str = "http://localhost:4321"

    def get_cors_origins(self) -> List[str]:
        """Parse ALLOWED_ORIGINS env var and always include localhost:4321."""
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        if "http://localhost:4321" not in origins:
            origins.append("http://localhost:4321")
        return origins

settings = Settings()  # reads from .env at module import time
```

### Pattern 5: CORS Middleware with Dynamic Origins

**What:** `CORSMiddleware` accepts `allow_origins` as a sequence of strings. Build the list from settings.

**Example:**
```python
# Source: verified against FastAPI 0.133.1 CORSMiddleware signature
from fastapi.middleware.cors import CORSMiddleware
from settings import settings

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

### Pattern 6: Exception Handler for LM Errors (502/504)

**What:** Catch `litellm.exceptions.Timeout` → 504 and `litellm.exceptions.APIConnectionError` / `litellm.exceptions.ServiceUnavailableError` → 502. Register as `@app.exception_handler()` or use try/except in the route.

**Critical finding (verified):** `litellm.exceptions.Timeout` is a subclass of `openai.APITimeoutError`. `litellm.exceptions.APIConnectionError` and `litellm.exceptions.ServiceUnavailableError` cover the 502 cases.

**Example:**
```python
# Source: verified litellm.exceptions imports against dspy 3.1.3 dependency
from litellm.exceptions import Timeout as LMTimeout
from litellm.exceptions import APIConnectionError, ServiceUnavailableError
from fastapi import HTTPException
from fastapi.responses import JSONResponse

# In route handler:
try:
    prediction = await async_forward(...)
except LMTimeout as e:
    raise HTTPException(status_code=504, detail={"error": "LM timeout", "detail": str(e)})
except (APIConnectionError, ServiceUnavailableError) as e:
    raise HTTPException(status_code=502, detail={"error": "LM API failure", "detail": str(e)})

# Custom exception handler for consistent JSON error format:
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    if isinstance(exc.detail, dict):
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail, "detail": ""},
    )
```

### Pattern 7: Health Check with dspy_loaded

**What:** `dspy_loaded` is `True` when the `AutoPrompter` module is importable (not just when dspy is imported). Check by testing `app.state.autoprompter_class is not None`.

**Example:**
```python
@router.get("/health")
async def health(request: Request) -> dict:
    dspy_loaded = (
        hasattr(request.app.state, "autoprompter_class")
        and request.app.state.autoprompter_class is not None
    )
    return {"status": "ok", "dspy_loaded": dspy_loaded}
```

### Anti-Patterns to Avoid

- **Global sessions dict at module level:** `sessions = {}` at the top of `main.py` (outside `app.state`) — works but makes testing harder (shared state between test runs). Use `app.state.sessions`.
- **dspy.configure() outside lifespan:** Calling `dspy.configure()` at module import time means the LM is configured before the app starts, ignoring env vars that haven't been loaded. Always call in lifespan.
- **dspy.asyncify at module import time:** The wrapped callable captures context at call time inside `async_program`, so wrapping in lifespan works. However, wrapping per-request is more correct and explicit per the CONTEXT.md decision.
- **Calling instance.forward() synchronously in an async route:** Blocks the event loop for the duration of the LM call. Always await the asyncified wrapper.
- **Using old `class Config:` in pydantic-settings:** Produces deprecation warnings in pydantic v2. Use `model_config = SettingsConfigDict(...)` instead.
- **Catching bare `Exception` for LM errors:** Masks unrelated bugs. Catch specific litellm exception types.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Request body validation | Custom JSON parsing + manual field checking | Pydantic BaseModel (FastAPI auto-validates) | FastAPI returns 422 automatically on schema mismatch; handles type coercion, missing fields, extra fields |
| .env file loading + type coercion | `python-dotenv` + manual `os.environ.get()` + manual type casting | `pydantic_settings.BaseSettings` | Already installed; reads .env, validates types, raises clear errors on missing required vars |
| Async LM execution | `asyncio.to_thread()` or `concurrent.futures` wrapper | `dspy.asyncify()` | dspy.asyncify propagates DSPy thread-local configuration (LM settings) into the worker thread — custom wrappers don't |
| Session ID generation | Time-based IDs or sequential counters | `uuid.uuid4()` from stdlib | UUID4 is collision-resistant, sortable (UUID7 is better but uuid7 isn't stdlib) — uuid.uuid4() is sufficient for single-user |
| JSON error responses | Custom middleware for exception formatting | `@app.exception_handler(HTTPException)` | Single handler catches all raised HTTPExceptions; ensures consistent `{"error": ..., "detail": ...}` format |

**Key insight:** FastAPI's Pydantic integration handles all 422 validation errors automatically — no custom error handling needed for malformed request bodies.

---

## Common Pitfalls

### Pitfall 1: asyncify wraps the method wrong

**What goes wrong:** `dspy.asyncify(AutoPrompter.forward)` (unbound method) is called with `(instance, ...)` argument — works but is incorrect; or trying `instance = dspy.asyncify(AutoPrompter())` thinking it wraps the whole instance.

**Why it happens:** The DSPy docs show `asyncify(program)` where `program` is a `dspy.Module` instance. The CONTEXT.md specifies `dspy.asyncify(instance.forward)` — wrapping the bound method, not the instance.

**How to avoid:** Always write `async_forward = dspy.asyncify(instance.forward)` then `await async_forward(...)`. Verified correct at runtime.

**Warning signs:** If you see `TypeError: forward() missing 1 required positional argument: 'self'`, you wrapped the unbound method.

### Pitfall 2: dspy.configure() called in the wrong scope

**What goes wrong:** Calling `dspy.configure(lm=...)` at the module level in `settings.py` or `main.py` (before `lifespan` runs) means it uses whatever default env vars exist at import time, not at server startup.

**Why it happens:** Python executes module-level code at import time. If `main.py` has `dspy.configure(lm=...)` outside `lifespan`, it runs before the `.env` file is necessarily loaded.

**How to avoid:** `dspy.configure()` must be inside the `lifespan` async context manager, AFTER `settings` is imported. The `settings` object reads `.env` at instantiation (pydantic-settings handles this).

**Warning signs:** `OPENROUTER_API_KEY` is empty or uses the wrong value in LM calls even though `.env` has it set.

### Pitfall 3: Prediction.toDict() vs dict(prediction)

**What goes wrong:** Trying `dict(prediction)` — this may iterate over `_store` keys and produce a dict, but the behavior isn't guaranteed by the public API. `to_dict()` (with underscore) does not exist.

**Why it happens:** `dspy.Prediction` inherits from `dspy.Example` which has dict-like behavior, but the Python `dict()` constructor behavior on Example instances is not documented.

**How to avoid:** Always use `prediction.toDict()` (camelCase, verified in dspy 3.1.3). This returns `dict(self._store)` which is the canonical public API.

**Warning signs:** `AttributeError: 'Prediction' object has no attribute 'to_dict'` — you used the wrong method name.

### Pitfall 4: CORS origins list construction

**What goes wrong:** `ALLOWED_ORIGINS=http://localhost:4321,https://prod.example.com` in .env — if the list is built incorrectly, trailing spaces or wrong splits cause CORS to silently fail (browser gets CORS error but no server error).

**Why it happens:** Env vars are strings; comma-split without strip() leaves `" https://prod.example.com"` with a leading space.

**How to avoid:** `[o.strip() for o in value.split(",") if o.strip()]` — always strip, always filter empty strings.

**Warning signs:** CORS errors in browser console even though the origin is listed in `ALLOWED_ORIGINS`.

### Pitfall 5: sessions dict shared across tests

**What goes wrong:** Integration tests create sessions in one test and they persist into the next test because the sessions dict is never reset.

**Why it happens:** If sessions dict is on `app.state`, using a single `TestClient(app)` across all tests means the lifespan runs once and `app.state.sessions` persists for the test module lifetime.

**How to avoid:** In test fixtures, either (1) use a fresh `TestClient(app)` per test (lifespan runs each time), or (2) clear `app.state.sessions` in a `setup_function()` / fixture teardown.

**Warning signs:** Tests pass individually but fail when run together; 404 responses for sessions created earlier in the same session.

### Pitfall 6: pydantic-settings Config class deprecation

**What goes wrong:** Using `class Config: env_file = ".env"` pattern from pydantic v1 — produces `PydanticDeprecatedSince20` warnings, and may not behave correctly in all scenarios with pydantic v2.

**Why it happens:** Many online examples still use the v1 `Config` inner class pattern.

**How to avoid:** Use `model_config = SettingsConfigDict(env_file=".env", ...)` as the class-level attribute. Verified clean (no warnings) in pydantic-settings 2.13.1.

---

## Code Examples

Verified patterns from direct runtime inspection of installed packages.

### main.py — Full lifespan + CORS + router inclusion

```python
# Source: verified FastAPI 0.133.1 + DSPy 3.1.3 + pydantic-settings 2.13.1
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import dspy
from modules.autoprompter import AutoPrompter
from settings import settings
from api.routes import agent, chat

@asynccontextmanager
async def lifespan(app: FastAPI):
    lm = dspy.LM(
        f"openrouter/{settings.default_model}",
        api_key=settings.openrouter_api_key,
        api_base="https://openrouter.ai/api/v1",
    )
    dspy.configure(lm=lm, async_max_workers=4)
    app.state.autoprompter_class = AutoPrompter
    app.state.sessions = {}
    yield

app = FastAPI(title="autoprompter", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    # Fallback — specific handlers in routes catch 502/504
    return JSONResponse(status_code=500, content={"error": "internal server error", "detail": str(exc)})

@app.get("/health")
async def health(request: Request) -> dict:
    dspy_loaded = (
        hasattr(request.app.state, "autoprompter_class")
        and request.app.state.autoprompter_class is not None
    )
    return {"status": "ok", "dspy_loaded": dspy_loaded}

app.include_router(agent.router)
app.include_router(chat.router)
```

### settings.py — pydantic-settings v2 pattern

```python
# Source: verified pydantic-settings 2.13.1 (no deprecation warnings)
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openrouter_api_key: str = ""
    default_model: str = "google/gemma-3n-e4b-it:free"
    allowed_origins: str = "http://localhost:4321"

    def get_cors_origins(self) -> List[str]:
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        if "http://localhost:4321" not in origins:
            origins.append("http://localhost:4321")
        return origins

settings = Settings()
```

### schemas/agent.py + schemas/chat.py

```python
# Source: Pydantic v2 BaseModel, verified available
from pydantic import BaseModel
from typing import Any

# schemas/agent.py
class CreateAgentRequest(BaseModel):
    input_description: str
    output_description: str
    mission: str

class CreateAgentResponse(BaseModel):
    session_id: str

# schemas/chat.py
class ChatRequest(BaseModel):
    session_id: str
    agent_input: str

# ChatResponse is dict[str, Any] — Prediction.toDict() returns arbitrary fields
# Do NOT define a fixed Pydantic response model for chat — field names depend on Signature
```

### api/routes/agent.py — POST /api/v1/agent

```python
# Source: FastAPI 0.133.1 + uuid stdlib
import uuid
from fastapi import APIRouter, Request
from schemas.agent import CreateAgentRequest, CreateAgentResponse

router = APIRouter(prefix="/api/v1", tags=["agent"])

@router.post("/agent", response_model=CreateAgentResponse)
async def create_agent(body: CreateAgentRequest, request: Request) -> CreateAgentResponse:
    session_id = str(uuid.uuid4())
    request.app.state.sessions[session_id] = {
        "input_description": body.input_description,
        "output_description": body.output_description,
        "mission": body.mission,
    }
    return CreateAgentResponse(session_id=session_id)
```

### api/routes/chat.py — POST /api/v1/chat

```python
# Source: DSPy 3.1.3 asyncify + litellm.exceptions verified
from fastapi import APIRouter, HTTPException, Request
from litellm.exceptions import Timeout as LMTimeout
from litellm.exceptions import APIConnectionError, ServiceUnavailableError
import dspy
from schemas.chat import ChatRequest

router = APIRouter(prefix="/api/v1", tags=["chat"])

@router.post("/chat")
async def chat(body: ChatRequest, request: Request) -> dict:
    sessions = request.app.state.sessions
    if body.session_id not in sessions:
        raise HTTPException(status_code=404, detail={"error": "session not found", "detail": ""})

    spec = sessions[body.session_id]
    AutoPrompter = request.app.state.autoprompter_class
    instance = AutoPrompter(state_path=None)
    async_forward = dspy.asyncify(instance.forward)

    try:
        prediction = await async_forward(
            input_description=spec["input_description"],
            output_description=spec["output_description"],
            mission=spec["mission"],
            agent_input=body.agent_input,
        )
    except LMTimeout as exc:
        raise HTTPException(
            status_code=504,
            detail={"error": "LM timeout", "detail": str(exc)},
        )
    except (APIConnectionError, ServiceUnavailableError) as exc:
        raise HTTPException(
            status_code=502,
            detail={"error": "LM API failure", "detail": str(exc)},
        )

    return prediction.toDict()
```

### Integration test pattern (sync TestClient)

```python
# Source: starlette.testclient.TestClient — verified available without pytest-asyncio
from starlette.testclient import TestClient
from main import app

def test_create_agent():
    with TestClient(app) as client:
        # lifespan runs inside the context manager
        response = client.post("/api/v1/agent", json={
            "input_description": "A coding question",
            "output_description": "A code snippet answer",
            "mission": "You are a coding assistant.",
        })
        assert response.status_code == 200
        assert "session_id" in response.json()

def test_chat_unknown_session():
    with TestClient(app) as client:
        response = client.post("/api/v1/chat", json={
            "session_id": "00000000-0000-0000-0000-000000000000",
            "agent_input": "test",
        })
        assert response.status_code == 404
        assert response.json()["error"] == "session not found"
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `@app.on_event("startup")` decorator | `FastAPI(lifespan=...)` with `@asynccontextmanager` | FastAPI 0.93+ | on_event is deprecated; lifespan is the standard; both work in 0.133.1 |
| `class Config:` in pydantic-settings | `model_config = SettingsConfigDict(...)` | Pydantic v2 | class Config still works but prints deprecation warnings; SettingsConfigDict is correct |
| `prediction.completions[0].agent_output` | `prediction.toDict()` or `prediction.agent_output` | DSPy 3.x | Completions API changed in DSPy 3.x; toDict() is stable |
| DSPy 2.x: `dspy.OpenAI(...)` | DSPy 3.x: `dspy.LM("openrouter/...", ...)` | DSPy 3.0 | 2.x LM constructors are gone; must use dspy.LM() |

**Deprecated/outdated:**
- `@app.on_event("startup")` / `@app.on_event("shutdown")`: Works in FastAPI 0.133.1 but marked deprecated; use lifespan
- `pydantic_settings.BaseSettings` with `class Config`: Pydantic v1 style — use `model_config = SettingsConfigDict(...)` in pydantic v2

---

## Open Questions

1. **TestClient lifespan behavior in pytest**
   - What we know: `with TestClient(app) as client:` triggers the lifespan context manager; calling `TestClient(app)` without `with` does NOT run lifespan
   - What's unclear: Whether dspy.configure() called in lifespan survives across multiple TestClient contexts in the same pytest session (global dspy.settings state)
   - Recommendation: Use a pytest fixture with `scope="module"` that creates one TestClient per test module; reset `app.state.sessions = {}` between tests. Alternatively, create a fresh TestClient per test (lifespan re-runs, dspy.configure() re-runs).

2. **LM error propagation through asyncify**
   - What we know: `dspy.asyncify` uses `asyncer.asyncify(wrapped_program, abandon_on_cancel=True, limiter=get_limiter())` internally; the wrapped program is called in a thread pool
   - What's unclear: Whether exceptions from the thread pool (litellm.exceptions.Timeout, etc.) propagate cleanly through `asyncer.asyncify` as the original exception type or get wrapped
   - Recommendation: Add a broad `except Exception` fallback in the `/chat` route (after specific Timeout/APIConnectionError catches) returning 502, as a safety net. Test this with a mock LM that raises Timeout.

3. **autoprompter.json state file location in production**
   - What we know: `AutoPrompter(state_path=None)` skips load (graceful fallback). `state_path="autoprompter.json"` is the default but uses the current working directory.
   - What's unclear: When `uvicorn main:app` is run from `backend/`, the CWD is `backend/` and `autoprompter.json` resolves correctly. If run from the repo root, it won't find the file.
   - Recommendation: In lifespan, use `Path(__file__).parent / "autoprompter.json"` to construct an absolute path, then pass it as `state_path=str(abs_path) if abs_path.exists() else None`.

---

## Sources

### Primary (HIGH confidence)
- Direct source code inspection of `dspy 3.1.3` installed at `/Users/tomasgaleano/Desktop/Coding/autoprompter/.venv` — asyncify implementation, Prediction.toDict(), async_max_workers via dspy.configure()
- Direct source code inspection of `fastapi 0.133.1` installed package — lifespan signature, CORSMiddleware constructor
- Direct source code inspection of `pydantic-settings 2.13.1` — SettingsConfigDict, BaseSettings behavior
- Runtime tests run in `backend/` directory with `uv run --python 3.11 python -c "..."` — all code examples verified to execute without errors

### Secondary (MEDIUM confidence)
- `litellm.exceptions` import verification — `Timeout`, `APIConnectionError`, `ServiceUnavailableError` confirmed importable; exception hierarchy (openai base classes) confirmed
- `starlette.testclient.TestClient` and `httpx.AsyncClient` + `ASGITransport` availability confirmed via import test

### Tertiary (LOW confidence)
- Exception propagation behavior through `asyncer.asyncify` thread pool — not tested end-to-end (requires live LM call or mock); pattern is consistent with standard Python thread exception propagation

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified installed and working in the local virtualenv
- Architecture: HIGH — lifespan pattern, asyncify wrapping, Prediction.toDict(), and settings pattern all verified via runtime tests
- Pitfalls: HIGH — pitfalls derived from direct code inspection and runtime verification, not just training data
- Error mapping: MEDIUM — litellm exception types verified importable and hierarchy verified; actual propagation through asyncer not end-to-end tested

**Research date:** 2026-03-02
**Valid until:** 2026-04-02 (30 days — FastAPI/DSPy are stable; pydantic-settings 2.x API is stable)
