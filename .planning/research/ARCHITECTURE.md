# Architecture Research

**Domain:** DSPy web interface / agent autoprompter (FastAPI + Astro + DSPy)
**Researched:** 2026-02-27
**Confidence:** MEDIUM — Core FastAPI and Astro patterns are HIGH confidence from training data (cutoff August 2025). DSPy-specific serving patterns are MEDIUM (evolving library, limited production case studies). Notebook-sync model is LOW (project-specific pattern, no standard prior art).

## Standard Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        DEVELOPMENT LAYER                         │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  Jupyter Notebook (source of truth for DSPy logic)       │   │
│  │  - autoprompter.ipynb                                    │   │
│  │  - Exports: AutoPrompter class, config, weights          │   │
│  └──────────────────────────────┬───────────────────────────┘   │
│                                 │ manual sync (copy/import)      │
└─────────────────────────────────┼───────────────────────────────┘
                                  │
┌─────────────────────────────────┼───────────────────────────────┐
│                  BACKEND (Python / FastAPI)                       │
│  ┌──────────────────────────────▼───────────────────────────┐   │
│  │  backend/modules/autoprompter.py  (synced from notebook)  │   │
│  └──────────────────────────────┬───────────────────────────┘   │
│                                 │ called by                      │
│  ┌──────────────────────────────▼───────────────────────────┐   │
│  │  backend/api/routes/prompt.py  (FastAPI router)           │   │
│  │  POST /api/v1/generate-prompt                             │   │
│  └──────────────────────────────┬───────────────────────────┘   │
│                                 │                                │
│  ┌──────────────────────────────▼───────────────────────────┐   │
│  │  backend/main.py  (FastAPI app, CORS, lifespan)           │   │
│  └──────────────────────────────┬───────────────────────────┘   │
└─────────────────────────────────┼───────────────────────────────┘
                                  │ HTTP (localhost:8000)
┌─────────────────────────────────┼───────────────────────────────┐
│                  FRONTEND (TypeScript / Astro)                    │
│  ┌──────────────────────────────▼───────────────────────────┐   │
│  │  frontend/src/lib/api.ts  (fetch wrapper / API client)    │   │
│  └──────────────────────────────┬───────────────────────────┘   │
│                                 │ called by                      │
│  ┌──────────────────────────────▼───────────────────────────┐   │
│  │  frontend/src/pages/index.astro  (main page)              │   │
│  │  frontend/src/components/PromptForm.astro                 │   │
│  │  frontend/src/components/PromptResult.astro               │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| Jupyter Notebook | DSPy experimentation, optimization runs, model evaluation | `autoprompter.ipynb` — source of truth, not deployed |
| `backend/modules/autoprompter.py` | Synced DSPy module — the `AutoPrompter` class | Extracted from notebook; pure Python, no HTTP concerns |
| `backend/api/routes/prompt.py` | HTTP handler for prompt generation endpoint | FastAPI `APIRouter`, Pydantic request/response models |
| `backend/main.py` | FastAPI app assembly, CORS config, startup/shutdown | App factory, router registration, lifespan for module init |
| `frontend/src/lib/api.ts` | API client isolating all HTTP calls to backend | `fetch()` wrappers, typed request/response, error handling |
| `frontend/src/pages/index.astro` | Main UI page | Astro page component, imports form/result components |
| `frontend/src/components/` | Interactive UI elements | Astro components; use `client:load` for interactive parts |

## Recommended Project Structure

This is a **monorepo** — single git repo, two top-level packages. Justification: single-developer side project, shared context across backend and frontend, no need for separate deployment pipelines at this scale. The notebook lives at the repo root as the explicit source of truth.

```
autoprompter/                     # repo root
├── notebook/
│   └── autoprompter.ipynb        # source of truth for DSPy logic
│
├── backend/                      # Python / FastAPI package
│   ├── pyproject.toml            # uv project config
│   ├── uv.lock
│   ├── main.py                   # FastAPI app entry point
│   ├── api/
│   │   ├── __init__.py
│   │   └── routes/
│   │       ├── __init__.py
│   │       └── prompt.py         # POST /api/v1/generate-prompt
│   ├── modules/
│   │   ├── __init__.py
│   │   └── autoprompter.py       # DSPy module (synced from notebook)
│   ├── schemas/
│   │   ├── __init__.py
│   │   └── prompt.py             # Pydantic request/response models
│   └── tests/
│       └── test_prompt.py
│
├── frontend/                     # TypeScript / Astro package
│   ├── package.json              # pnpm project config
│   ├── pnpm-lock.yaml
│   ├── astro.config.mjs
│   ├── tsconfig.json
│   └── src/
│       ├── pages/
│       │   └── index.astro       # main page
│       ├── components/
│       │   ├── PromptForm.astro  # intention input form
│       │   └── PromptResult.astro # generated prompt display
│       └── lib/
│           └── api.ts            # backend API client
│
└── .planning/                    # GSD planning files
```

### Structure Rationale

- **`notebook/` at root:** Makes the source-of-truth relationship explicit. The notebook is a first-class project artifact, not a scratch pad hidden in `backend/`.
- **`backend/modules/` vs `backend/api/`:** Clean separation between "DSPy logic" (modules/) and "HTTP adapter" (api/). When the notebook logic changes, only `modules/autoprompter.py` needs updating — routes and schemas stay stable.
- **`backend/schemas/`:** Pydantic models live here, separate from routes. They define the API contract independently of both the HTTP layer and the DSPy layer.
- **`frontend/src/lib/api.ts`:** All backend calls go through one file. When the backend URL changes (dev vs prod), there is one place to update.
- **`frontend/src/components/`:** Astro components; any island that needs client-side interactivity (form submission) uses `client:load`.

## Architectural Patterns

### Pattern 1: Module Isolation — DSPy Layer Separate from HTTP Layer

**What:** The `AutoPrompter` DSPy module is a plain Python class that knows nothing about HTTP, FastAPI, or Pydantic. The FastAPI route instantiates it and calls it.

**When to use:** Always. This is the core architectural discipline for this project.

**Trade-offs:** Slightly more boilerplate. Payoff: when DSPy logic changes (from notebook sync), the HTTP layer is untouched. The module can be unit-tested without spinning up the server.

**Example:**
```python
# backend/modules/autoprompter.py — NO FastAPI imports
import dspy

class AutoPrompter(dspy.Module):
    def __init__(self):
        super().__init__()
        self.generate = dspy.ChainOfThought("intention -> agent_prompt")

    def forward(self, intention: str) -> dspy.Prediction:
        return self.generate(intention=intention)
```

### Pattern 2: App Lifespan for Module Initialization

**What:** DSPy module is loaded once at server startup using FastAPI's `lifespan` context manager, not re-instantiated on every request.

**When to use:** Always — DSPy modules may load model weights or compiled optimizer state.

**Trade-offs:** Module state is shared across requests (fine for single-user tool). Startup is slower; health-check endpoint should wait until lifespan completes.

**Example:**
```python
# backend/main.py
from contextlib import asynccontextmanager
from fastapi import FastAPI
from backend.modules.autoprompter import AutoPrompter
import dspy

@asynccontextmanager
async def lifespan(app: FastAPI):
    lm = dspy.LM("openai/gpt-4o-mini")
    dspy.configure(lm=lm)
    app.state.autoprompter = AutoPrompter()
    yield

app = FastAPI(lifespan=lifespan)
```

### Pattern 3: API Client Isolation in Astro Frontend

**What:** All calls to the FastAPI backend are encapsulated in `frontend/src/lib/api.ts`. Astro components import from this file only.

**When to use:** Always.

**Example:**
```typescript
// frontend/src/lib/api.ts
const API_BASE = import.meta.env.PUBLIC_API_URL ?? "http://localhost:8000";

export async function generatePrompt(intention: string): Promise<{ agent_prompt: string }> {
  const res = await fetch(`${API_BASE}/api/v1/generate-prompt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ intention }),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}
```

### Pattern 4: Notebook-to-Module Sync Protocol

**What:** Manual sync. Developer extracts stable DSPy logic from notebook into `backend/modules/autoprompter.py`. No runtime dependency between notebook and backend.

**Sync procedure:**
1. Stabilize logic in notebook (all cells run, outputs look correct)
2. Copy `AutoPrompter` class to `backend/modules/autoprompter.py`
3. Copy any compiled optimizer state files (e.g., `autoprompter_compiled.json`) to `backend/modules/`
4. Run `uv run pytest backend/tests/`
5. Restart FastAPI server

## Data Flow

### Request Flow

```
[User types intention in PromptForm]
    |
    | form submit (client-side JS via client:load island)
    v
[api.ts generatePrompt(intention)]
    |
    | POST /api/v1/generate-prompt  {"intention": "..."}
    v
[FastAPI route validates via Pydantic PromptRequest]
    |
    v
[AutoPrompter.forward(intention="...")]
    |
    | DSPy ChainOfThought → LM API call (1-5s) → structured prediction
    v
[dspy.Prediction returned]
    |
    | route maps prediction.agent_prompt to PromptResponse
    v
[HTTP 200 JSON {"agent_prompt": "..."}]
    |
    | api.ts resolves Promise
    v
[PromptResult component renders agent_prompt]
```

### Notebook Sync Flow

```
[Notebook: experiment → iterate → optimize]
    |
    | developer decision: "logic is stable"
    v
[Copy AutoPrompter class to backend/modules/autoprompter.py]
    |
    v
[uv run pytest backend/tests/ — verify]
    |
    v
[Restart FastAPI server]
    |
    v
[Web app reflects latest notebook logic]
```

### Key Data Flows

1. **Intention → Prompt:** User string enters via Astro form, crosses HTTP as JSON, enters DSPy module as Python string, DSPy produces prediction, returns as JSON, rendered in Astro component.
2. **Notebook → Backend:** Manual copy of Python class. No runtime dependency — the developer is the sync mechanism.
3. **DSPy → LM API:** Internal to DSPy. FastAPI is unaware except through latency (1-5s typical). Primary source of response delay.

## Scaling Considerations

Single-user side project. Scaling is not a v1 concern.

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 1 user (now) | Monolith monorepo, module singleton in app.state, synchronous LM call is fine |
| 5-10 users | Wrap `module()` in `asyncio.to_thread()` to avoid blocking the event loop |
| 100+ users | Background task queue, streaming SSE response, horizontal FastAPI scaling |

### Scaling Priorities

1. **First bottleneck:** LM API latency (1-5s) blocks the event loop if DSPy calls are synchronous. Fix: `asyncio.to_thread(module, intention=...)`.
2. **Second bottleneck:** LM API rate limits. Fix: per-endpoint rate limiting before scaling horizontally.

## Anti-Patterns

### Anti-Pattern 1: DSPy Logic Inside the Route Handler

**What people do:** Define DSPy signatures and ChainOfThought calls directly inside the FastAPI route function.

**Why it's wrong:** When notebook logic changes, the developer must understand route code to update it. Tests require an HTTP client. Module can't be reused outside FastAPI.

**Do this instead:** `AutoPrompter` class in `backend/modules/autoprompter.py`. Route only calls `module(intention=...)` and maps the result.

### Anti-Pattern 2: Importing the Notebook at Runtime

**What people do:** Use `nbformat`/`nbconvert` to dynamically execute the notebook from the FastAPI server as an "auto-sync" mechanism.

**Why it's wrong:** Creates runtime dependency on Jupyter, brittle cell execution state, and notebook-specific globals. Not testable. Notebook cells are not designed for function imports.

**Do this instead:** Manual sync. Extract the stable class to a `.py` file. The notebook is for exploration; the `.py` file is the deployable artifact.

### Anti-Pattern 3: SSR Fetch for a User-Triggered Interaction

**What people do:** Use Astro SSR to fetch from the FastAPI backend at page load time, shipping static HTML.

**Why it's wrong:** Prompt generation is user-triggered (submit button), not page-load-triggered. SSR fetch would hit the LM API on every page request.

**Do this instead:** `client:load` island component calls `api.ts` from the browser on form submit. Page itself is static.

### Anti-Pattern 4: Global DSPy Configuration in the Module File

**What people do:** Call `dspy.configure(lm=...)` inside `autoprompter.py` at import time.

**Why it's wrong:** DSPy uses a global LM config. Setting it at import time triggers real LM initialization in tests, prevents different configs for test vs prod.

**Do this instead:** `dspy.configure()` called once in `backend/main.py` inside `lifespan`. The module file is configuration-agnostic.

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| LM API (OpenAI/Anthropic/etc.) | Called by DSPy internally via configured LM object | API key via environment variable, consumed in `lifespan`. FastAPI has no direct LM dependency. |
| Jupyter (development only) | None at runtime | Notebook is development tool only. No runtime integration. |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Astro frontend ↔ FastAPI backend | HTTP REST JSON | CORS must be configured on FastAPI for dev (port 4321 → port 8000). Prod: same-origin via reverse proxy is optional. |
| FastAPI route ↔ DSPy module | Direct Python call | `module(intention=...)` returns `dspy.Prediction`. Route extracts fields by name — if DSPy changes prediction field names after a notebook sync, route must update. |
| DSPy module ↔ LM API | DSPy-managed HTTP | FastAPI is unaware. Latency and rate limits surface as slow/failed responses. |
| Notebook ↔ `modules/autoprompter.py` | Manual copy | Process boundary, not a runtime boundary. Developer is the sync mechanism. |

## Build Order Implications

```
1. DSPy module (autoprompter.py)           — no deps, unit-testable in isolation
        |
        v
2. Pydantic schemas (schemas/prompt.py)    — no deps, defines API contract
        |
        v
3. FastAPI route (api/routes/prompt.py)    — depends on module + schemas
        |
        v
4. FastAPI app assembly (main.py)          — depends on route + lifespan
        |
        v
5. Astro API client (lib/api.ts)           — depends on knowing API contract
        |
        v
6. Astro components (PromptForm etc.)      — depends on API client
        |
        v
7. Astro page (index.astro)                — depends on components
```

**Recommended roadmap phase sequence:**
- Phase 1: Scaffold monorepo, `pyproject.toml` (uv), `package.json` (pnpm), directory structure
- Phase 2: DSPy module in isolation — `modules/autoprompter.py`, verify with `python -c` or pytest
- Phase 3: FastAPI wrapper — schemas, route, app, lifespan, CORS
- Phase 4: Astro frontend — `api.ts`, `PromptForm`, `PromptResult`, `index.astro`
- Phase 5: End-to-end wiring, dev-run scripts, smoke test

## Sources

- FastAPI official docs — project structure, lifespan, APIRouter patterns (training data, HIGH confidence for FastAPI >= 0.93 / 0.100+)
- Astro official docs — component islands, `client:load` directive, static vs SSR modes (training data, HIGH confidence for Astro >= 3.x)
- DSPy module and ChainOfThought patterns (training data, MEDIUM confidence — DSPy API evolves quickly; verify against DSPy >= 2.5 at dspy.ai before implementation)
- Notebook-to-module sync pattern — original design reasoning (no prior art; LOW confidence on community best practices, but logically sound for the constraint set)
- NOTE: WebSearch and WebFetch were unavailable during this research session. All findings are from training data (cutoff August 2025). DSPy-specific patterns especially should be verified against current docs before implementation.

---
*Architecture research for: FastAPI + Astro + DSPy autoprompter with notebook-first development model*
*Researched: 2026-02-27*
