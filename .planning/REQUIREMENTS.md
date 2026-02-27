# Requirements — autoprompter v1

**Project:** autoprompter — DSPy-powered agent prompt generation web interface
**Milestone:** v1 — Core web app mirroring notebook functionality
**Depth:** Quick (3-5 phases)
**Mode:** Interactive

---

## Scope Statement

Build a single-user web interface for DSPy-powered agent prompt generation. The user provides an "intention" (what they want an agent to do) and receives an optimized prompt. Frontend: Astro + Preact island. Backend: FastAPI wrapping a DSPy module manually synced from the companion Jupyter notebook.

---

## Requirements by Category

### CORE — User Interaction (Frontend)

| ID | Requirement | Priority | Complexity | Notes |
|----|-------------|----------|------------|-------|
| REQ-FE-001 | Intention text input field (multiline) | P1 | LOW | Single text area for entering the desired agent intention |
| REQ-FE-002 | Generate button that submits intention to backend | P1 | LOW | Triggers POST to `/api/v1/generate-prompt` |
| REQ-FE-003 | Loading indicator shown during DSPy generation (1–30s) | P1 | LOW | Spinner or progress indicator; non-negotiable given DSPy latency |
| REQ-FE-004 | Generated prompt display (read-only, formatted) | P1 | LOW | Pre-formatted text block with the generated agent prompt |
| REQ-FE-005 | Copy to clipboard button | P1 | LOW | Copies generated prompt text to system clipboard |
| REQ-FE-006 | Error display for failed generations | P1 | LOW | Friendly error message when backend returns error or times out |
| REQ-FE-007 | Generation history (localStorage, last 20 entries) | P2 | LOW | Persist previous intention→prompt pairs client-side; no backend changes |
| REQ-FE-008 | Export prompt as .txt download | P2 | LOW | Browser-side download of generated prompt text; no backend changes |
| REQ-FE-009 | Model selector dropdown | P2 | MEDIUM | UI control to select LM (GPT-4o-mini, Claude, etc.); sends model choice to backend |
| REQ-FE-010 | Streaming output display | P2 | HIGH | Display tokens as they stream from backend SSE; replaces loading spinner |

### CORE — API Layer (Backend)

| ID | Requirement | Priority | Complexity | Notes |
|----|-------------|----------|------------|-------|
| REQ-BE-001 | POST `/api/v1/generate-prompt` endpoint | P1 | LOW | Accepts `{intention: string}`, returns `{agent_prompt: string}` |
| REQ-BE-002 | DSPy `AutoPrompter` module initialized at startup | P1 | LOW | Loaded once in FastAPI `lifespan`, stored in `app.state` |
| REQ-BE-003 | DSPy calls wrapped with `dspy.asyncify()` | P1 | LOW | Required to avoid blocking FastAPI event loop; use `async_max_workers=4` |
| REQ-BE-004 | CORS configured for dev (port 4321) and prod (env var) | P1 | LOW | `CORSMiddleware` with origins from `settings.cors_origins` |
| REQ-BE-005 | Structured error responses (JSON) for all DSPy failures | P1 | LOW | HTTP 422 for invalid input, 502 for LM API failures, 504 for timeouts |
| REQ-BE-006 | GET `/health` endpoint | P1 | LOW | Returns `{status: "ok", dspy_loaded: bool}` |
| REQ-BE-007 | Model selection API: accept `model` param in request body | P2 | MEDIUM | Uses `dspy.context(lm=...)` for per-request override (thread-safe) |
| REQ-BE-008 | Streaming endpoint: GET `/api/v1/generate-prompt/stream` (SSE) | P2 | HIGH | Server-sent events using `dspy.streamify`; separate endpoint from blocking version |

### CORE — Infrastructure

| ID | Requirement | Priority | Complexity | Notes |
|----|-------------|----------|------------|-------|
| REQ-INFRA-001 | Monorepo structure: `backend/` + `frontend/` + `notebook/` | P1 | LOW | Single git repo, two packages, notebook at `notebook/autoprompter.ipynb` |
| REQ-INFRA-002 | `backend/pyproject.toml` managed with `uv` | P1 | LOW | DSPy pinned to exact version (`dspy==3.1.3`); `fastapi[standard]` |
| REQ-INFRA-003 | `frontend/package.json` managed with `pnpm` | P1 | LOW | Astro 5.x + `@astrojs/preact` integration |
| REQ-INFRA-004 | `.env` for secrets; `.env.example` committed | P1 | LOW | `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`; `PUBLIC_API_URL` for Astro |
| REQ-INFRA-005 | Dev-run scripts: start backend + frontend independently | P1 | LOW | `uv run uvicorn` for backend; `pnpm dev` for frontend |

### CORE — Notebook Sync Protocol

| ID | Requirement | Priority | Complexity | Notes |
|----|-------------|----------|------------|-------|
| REQ-SYNC-001 | Manual sync: notebook stays self-contained | P1 | N/A | Developer manually copies stable `AutoPrompter` class to `backend/modules/autoprompter.py` |
| REQ-SYNC-002 | Compiled DSPy state saved from notebook, loaded at backend startup | P1 | LOW | `program.save("autoprompter.json")` in notebook; `program.load(...)` in FastAPI lifespan |
| REQ-SYNC-003 | `backend/modules/autoprompter.py` is configuration-agnostic | P1 | LOW | No `dspy.configure()` calls in module file; LM configured only in `main.py` lifespan |

---

## Out of Scope (v1)

| Feature | Reason |
|---------|--------|
| User authentication | Single-user personal tool; adds complexity without value |
| Persistent database (PostgreSQL, SQLite) | localStorage sufficient for single-user history |
| Evaluation/scoring system | Second product; needs job runner + result storage |
| Real-time collaboration | Not applicable to personal side-project |
| Mobile-native app | Web-first; responsive design sufficient |
| Dynamic notebook execution at runtime | Architectural anti-pattern; notebook is dev-only |

---

## Phasing Notes

Given Quick depth and the build-order dependency between backend and frontend:
- **Phase 1:** Monorepo scaffold + infrastructure (INFRA requirements)
- **Phase 2:** FastAPI backend + DSPy integration (P1 BE requirements)
- **Phase 3:** Astro frontend core loop (P1 FE requirements)
- **Phase 4:** Optional features: history, export, model selector, streaming (P2 requirements)

The streaming endpoint (REQ-FE-010 + REQ-BE-008) may need a dedicated phase or can be a stretch goal within Phase 4 given MEDIUM-HIGH complexity.

---

## Open Questions (from research)

- What DSPy `Signature` does the current notebook define? (Determines Pydantic models for REQ-BE-001)
- Is the optimizer already compiled? (Affects `app.state` setup in REQ-BE-002)
- Streaming: `dspy.streamify` API maturity in DSPy 3.x should be verified before Phase 4

---

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| REQ-INFRA-001 | Phase 1 | Pending |
| REQ-INFRA-002 | Phase 1 | Pending |
| REQ-INFRA-003 | Phase 1 | Pending |
| REQ-INFRA-004 | Phase 1 | Pending |
| REQ-INFRA-005 | Phase 1 | Pending |
| REQ-SYNC-001 | Phase 1 | Pending |
| REQ-SYNC-002 | Phase 2 | Pending |
| REQ-SYNC-003 | Phase 2 | Pending |
| REQ-BE-001 | Phase 3 | Pending |
| REQ-BE-002 | Phase 3 | Pending |
| REQ-BE-003 | Phase 3 | Pending |
| REQ-BE-004 | Phase 3 | Pending |
| REQ-BE-005 | Phase 3 | Pending |
| REQ-BE-006 | Phase 3 | Pending |
| REQ-FE-001 | Phase 4 | Pending |
| REQ-FE-002 | Phase 4 | Pending |
| REQ-FE-003 | Phase 4 | Pending |
| REQ-FE-004 | Phase 4 | Pending |
| REQ-FE-005 | Phase 4 | Pending |
| REQ-FE-006 | Phase 4 | Pending |
| REQ-FE-007 | Phase 5 | Pending |
| REQ-FE-008 | Phase 5 | Pending |
| REQ-FE-009 | Phase 5 | Pending |
| REQ-FE-010 | Phase 5 | Pending |
| REQ-BE-007 | Phase 5 | Pending |
| REQ-BE-008 | Phase 5 | Pending |
