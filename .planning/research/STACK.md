# Stack Research

**Domain:** DSPy-powered web interface / agent autoprompter
**Researched:** 2026-02-27
**Confidence:** HIGH (all core versions verified against PyPI, official docs, and official changelogs)

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Python | 3.12 | Backend runtime | DSPy 3.x requires >=3.10, <3.15. 3.12 is the current stable LTS with the best performance and tooling support. Avoid 3.13+ until ecosystem catches up. |
| DSPy | 3.1.3 | LLM prompt optimization pipeline | The project's core dependency. Version 3.x is a major rewrite vs 2.x — module API, optimizer API, and LM configuration changed significantly. Verified: pypi.org/project/dspy (released Feb 5, 2026). |
| FastAPI | 0.133.1 | HTTP API framework wrapping DSPy | Async-native ASGI framework. Pydantic v2 integration built-in. Auto-generates OpenAPI docs. Verified: pypi.org/project/fastapi (released Feb 25, 2026). |
| uvicorn | latest (via fastapi[standard]) | ASGI server running FastAPI | The standard ASGI server for FastAPI. Installing `fastapi[standard]` pulls in `uvicorn[standard]` which includes `uvloop` for production-grade concurrency. |
| Pydantic | v2 (via fastapi) | Request/response validation and settings | Installed automatically with FastAPI. v2 is 10–20x faster than v1 for model parsing. All FastAPI I/O types must use Pydantic v2 models. |
| pydantic-settings | >=2.3 | Environment variable and .env management | Official FastAPI recommendation over `python-dotenv`. Provides type-safe config with `BaseSettings`, automatic validation at startup, and easy test overrides via `@lru_cache` + `Depends`. |
| Node.js | 18.17.1+ | Astro frontend runtime | Required minimum for Astro 5.x. Use Node 20 LTS for best compatibility. |
| Astro | 5.18.0 | Frontend framework | Ships zero JS by default. Islands architecture hydrates only interactive components. Perfect for this use case: mostly static form UI with one or two interactive widgets. v6 beta exists but not production-ready yet. Verified: github.com/withastro/astro/releases (released Feb 25, 2026). |
| Preact | latest | Interactive island components | 3KB gzipped vs React's ~40KB. Same JSX/hooks API as React. For a minimal form UI (one text input + result display), Preact is the correct choice — React's ecosystem depth is not needed here. Use `@astrojs/preact` integration. |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `python-multipart` | latest | Form data parsing | Required by FastAPI when accepting form submissions. Install alongside FastAPI if using HTML form POST. |
| `httpx` | >=0.27 | Async HTTP client for Python | Needed if the FastAPI backend must call external APIs (e.g., OpenAI directly, not through DSPy). Not needed if all LLM calls go through `dspy.LM`. |
| `nanostores` | latest | Shared state across Astro islands | The Astro-recommended state manager for islands. Tiny (~265 bytes). Use when multiple Preact islands need to share state (e.g., form input + result display). |
| `@nanostores/preact` | latest | Preact bindings for nanostores | Required when using nanostores with Preact islands. |
| `@astrojs/preact` | latest | Astro integration for Preact | Required to use Preact components as interactive islands in Astro. Install via `pnpm astro add preact`. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `uv` | Python package manager | Replaces pip/poetry/conda. `uv init`, `uv add`, `uv run`, `uv sync` are the primary commands. Commit `uv.lock` to version control. Use `uv add --dev` for dev-only dependencies. |
| `pnpm` | Node package manager | Disk-efficient, strict dependency resolution. `pnpm create astro@latest` to scaffold. `pnpm-lock.yaml` should be committed. |
| `ruff` | Python linter + formatter | Fastest Python linter. Replaces flake8, isort, and black with a single tool. Install via `uv add --dev ruff`. |
| `pytest` | Python test runner | Standard. Install via `uv add --dev pytest pytest-asyncio` for testing async FastAPI endpoints. |
| `httpx` (test) | Async test client | FastAPI's recommended test client. Use `TestClient` for sync tests or `AsyncClient` for async. Install via `uv add --dev httpx`. |

---

## Installation

```bash
# ---- Python / FastAPI backend ----
# Initialize project
uv init backend
cd backend
uv python pin 3.12

# Core dependencies
uv add "fastapi[standard]"   # pulls uvicorn[standard] + pydantic v2
uv add dspy
uv add pydantic-settings

# Dev dependencies
uv add --dev ruff pytest pytest-asyncio httpx

# ---- Astro frontend ----
pnpm create astro@latest frontend
cd frontend

# Add Preact integration (interactive islands)
pnpm astro add preact

# Shared state if needed
pnpm add nanostores @nanostores/preact
```

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Preact | React (`@astrojs/react`) | Only if you need advanced React ecosystem packages (complex state machines, React-specific third-party widgets). For this project's simple form UI, React's size overhead is not justified. |
| Preact | Svelte (`@astrojs/svelte`) | If the team strongly prefers Svelte's template syntax. Svelte is excellent but introduces a different template mental model vs JSX for a project likely aligned with React-style code. |
| Preact | Vanilla JS (`<script>` tags) | For trivially simple interactions (one button, one fetch call). If the UI stays at one input + one output, consider skipping Preact entirely and using a plain `<script>` tag in `.astro`. |
| pydantic-settings | python-dotenv | Never in 2025+. `python-dotenv` has no type validation, silent failures, and global state mutation via `os.environ`. `pydantic-settings` is the FastAPI official recommendation. |
| DSPy `dspy.asyncify` | Running DSPy synchronously in `async def` endpoint | Never. DSPy modules are synchronous and will block the event loop if called directly in an async FastAPI endpoint. Always wrap with `dspy.asyncify()`. |
| FastAPI | Flask | If you don't need async, auto-docs, or Pydantic integration. Flask is valid but requires more boilerplate for what FastAPI gives for free. Given the project is already decided on FastAPI, this is not a real alternative. |
| uvicorn (via fastapi[standard]) | Gunicorn + uvicorn workers | In production with multiple CPU cores. For a single-user side project served locally, plain uvicorn is correct. If deployed to a server, add `gunicorn -w 4 -k uvicorn.workers.UvicornWorker`. |
| Astro 5.x | Astro 6 (beta) | When v6 reaches stable. v6.0.0-beta.13 was released Feb 17, 2026 — do not use beta in a production codebase. |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `dspy-ai` (PyPI package name) | The legacy package name. Both `dspy` and `dspy-ai` point to the same library, but `dspy` is the canonical name. Using `dspy-ai` adds confusion in `pyproject.toml`. | `dspy` |
| `python-dotenv` as primary config | Silent failures if `.env` missing, returns `True` even when no file loaded, mutates global `os.environ`, no type validation. | `pydantic-settings` with `BaseSettings` |
| Global Astro install (`pnpm add -g astro`) | Astro explicitly does not support global installation. Running `pnpm create astro@latest` handles everything. | `pnpm create astro@latest` |
| Calling DSPy synchronously inside `async def` | DSPy modules are synchronous; calling them directly in an async FastAPI route blocks the entire event loop. Every concurrent request stalls. | `dspy.asyncify(program)` to wrap in a thread pool |
| `dspy.MIPROv2` or other optimizers in hot path | Optimizers are offline training tools. They are expensive (many LLM calls). Never run an optimizer per user request. Run optimizer offline, save the optimized program, and load it at startup. | `program.save()` / `program.load()` to persist optimized weights |
| `allow_origins=["*"]` in production CORS | Opens the API to any origin. Safe for local dev only. | Explicit origin list: `["http://localhost:4321"]` for dev, `["https://your-domain.com"]` for prod |
| DSPy 2.x (install `dspy==2.*`) | DSPy 3.x is a breaking rewrite. The module API, signature API, and LM configuration all changed. Online resources using `dspy.OpenAI(...)` are 2.x docs — ignore them. | `dspy` 3.x with `dspy.LM("openai/gpt-4o")` and `dspy.configure(lm=lm)` |
| `npm` or `yarn` for frontend | Project constraint specifies pnpm. Using other package managers creates lockfile conflicts. | `pnpm` exclusively |
| `pip`, `poetry`, or `conda` for backend | Project constraint specifies uv. uv replaces all of these and is faster. | `uv` exclusively |

---

## Stack Patterns by Variant

**If the DSPy module needs to call external APIs (e.g., OpenAI) at runtime:**
- Set `OPENAI_API_KEY` (or `ANTHROPIC_API_KEY`) in `.env`
- Load via pydantic-settings and pass `api_key` to `dspy.LM()` at startup
- DSPy handles LiteLLM routing under the hood — no need to import litellm directly

**If the optimizer was already run in Jupyter and the optimized program was saved:**
- Call `program.load("optimized_program.json")` at FastAPI startup (in a `lifespan` context manager)
- Do not re-run the optimizer on server startup — too expensive
- Wrap loaded program once: `async_program = dspy.asyncify(program)`

**If the DSPy module needs to stream partial results to the UI:**
- Use `dspy.streamify(program)` instead of `dspy.asyncify`
- Return `StreamingResponse` with `media_type="text/event-stream"` from FastAPI
- On the Astro/Preact side, use the `EventSource` API or `fetch` with a readable stream reader

**If the UI needs no interactive islands (purely static HTML form):**
- Skip Preact entirely — use a plain `<form>` in `.astro` with a native `<script>` tag
- POST to the FastAPI endpoint, reload page with result in query param or use `fetch` in a vanilla JS handler
- This is the simplest possible approach and may be sufficient for v1

---

## DSPy 3.x API Quick Reference

DSPy 3.x changed significantly from 2.x. Key patterns for this project:

```python
# Configure once at startup (NOT per-request)
import dspy

lm = dspy.LM("openai/gpt-4o-mini", api_key=settings.openai_api_key)
dspy.configure(lm=lm)

# Define a signature (inputs → outputs)
class AutoPrompter(dspy.Signature):
    """Generate an optimized prompt for an LLM agent."""
    intention: str = dspy.InputField(desc="What the agent should do")
    agent_prompt: str = dspy.OutputField(desc="An optimized prompt for the agent")

# Wrap in a module
class AutoPrompterModule(dspy.Module):
    def __init__(self):
        self.generate = dspy.ChainOfThought(AutoPrompter)

    def forward(self, intention: str) -> dspy.Prediction:
        return self.generate(intention=intention)

# Wrap for async use in FastAPI (do this once at startup)
program = AutoPrompterModule()
async_program = dspy.asyncify(program)

# Use in FastAPI endpoint
@app.post("/generate")
async def generate(request: GenerateRequest) -> GenerateResponse:
    result = await async_program(intention=request.intention)
    return GenerateResponse(agent_prompt=result.agent_prompt)
```

---

## CORS Configuration (FastAPI)

```python
from fastapi.middleware.cors import CORSMiddleware

# Development: Astro dev server runs on port 4321
# Production: replace with deployed frontend URL
origins = [
    "http://localhost:4321",   # Astro default dev port
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,   # No auth = no credentials needed
    allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"],
)
```

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| `dspy==3.1.3` | Python 3.10–3.14 | Python 3.12 recommended. Do not use 3.9 (dropped). |
| `fastapi==0.133.x` | `pydantic>=2.0` | FastAPI 0.100+ requires Pydantic v2. Pydantic v1 not supported. |
| `pydantic-settings>=2.3` | `pydantic>=2.6` | Installed alongside FastAPI automatically. |
| `astro@5.x` | Node.js 18.17.1+ | Node 20 LTS recommended. Node 18 EOL April 2025 — use Node 20+. |
| `@astrojs/preact` | `preact>=10.0` | Official Astro integration; installs compatible Preact version automatically. |

---

## Sources

- https://pypi.org/project/dspy/ — DSPy 3.1.3 version, Python requirements, release date (verified Feb 2026)
- https://dspy.ai/ — DSPy 3.x configuration API (`dspy.LM`, `dspy.configure`, `dspy.Signature`)
- https://dspy.ai/tutorials/deployment/ — DSPy + FastAPI deployment pattern, `dspy.asyncify` usage
- https://dspy.ai/api/utils/asyncify/ — `dspy.asyncify` function signature and return type
- https://dspy.ai/tutorials/async/ — Async execution patterns (`dspy.asyncify`, `dspy.streamify`)
- https://pypi.org/project/fastapi/ — FastAPI 0.133.1 version, release date (verified Feb 2026)
- https://fastapi.tiangolo.com/tutorial/cors/ — CORS middleware configuration
- https://fastapi.tiangolo.com/advanced/settings/ — pydantic-settings official recommendation
- https://github.com/withastro/astro/releases — Astro 5.18.0 version (verified Feb 25, 2026)
- https://docs.astro.build/en/install-and-setup/ — Astro pnpm setup, Node.js requirements, TypeScript strict default
- https://docs.astro.build/en/guides/integrations-guide/preact/ — Official @astrojs/preact integration
- https://docs.astral.sh/uv/guides/projects/ — uv project setup commands
- https://docs.pydantic.dev/latest/concepts/pydantic_settings/ — pydantic-settings BaseSettings API

---
*Stack research for: DSPy web interface / agent autoprompter (FastAPI + Astro)*
*Researched: 2026-02-27*
