# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-27)

**Core value:** Users can construct and iterate on agent prompts through a web interface without needing Jupyter
**Current focus:** Phase 3 — FastAPI Backend

## Current Position

Phase: 3 of 5 (FastAPI Backend) — In Progress
Plan: 2 of 3 in current phase (03-02 COMPLETE)
Status: 03-02 complete — agent.py + chat.py routes ready; next: 03-03 (main.py assembly)
Last activity: 2026-03-02 — 03-02 executed (POST /api/v1/agent + POST /api/v1/chat routes)

Progress: [███████░░░] 60%

## Performance Metrics

**Velocity:**
- Total plans completed: 3 (01-01, 01-02, 01-03)
- Average duration: 3 min
- Total execution time: 0.17 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-scaffold | 3/3 | ~10 min | ~3 min |

**Recent Trend:**
- Last 5 plans: 01-01 (5 min), 01-02 (3 min), 01-03 (2 min)
- Trend: improving (scaffold plans getting faster)

*Updated after each plan completion*
| Phase 01 P01 | 7 | 3 tasks | 13 files |
| Phase 01-scaffold P03 | 2 | 2 tasks | 2 files |
| Phase 02-dspy-module P01 | 3 | 2 tasks | 4 files |
| Phase 02-dspy-module P02 | 2 | 1 task | 1 file |
| Phase 03-fastapi-backend P01 | 1 | 2 tasks | 4 files |
| Phase 03-fastapi-backend P02 | 1 | 2 tasks | 3 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- All phases: `dspy.asyncify()` required for all DSPy calls in FastAPI routes — never call synchronously
- All phases: DSPy 3.x API only (`dspy.LM`, `dspy.configure`) — 2.x API is incompatible and must be ignored
- Phase 1: `dspy==3.1.3` pinned in `pyproject.toml` from day one; do not upgrade without testing
- Phase 1: CORS origins from `ALLOWED_ORIGINS` env var, never hardcoded wildcard
- Phase 1: frontend files created manually (not via `pnpm create astro`) to avoid interactive prompts in scripted execution
- Phase 1: root .gitignore required `!frontend/src/lib/` negation — Python lib/ pattern silently ignored TypeScript source
- Phase 1: `jsxImportSource: "preact"` (not "react") in tsconfig.json for Preact JSX transform compatibility
- Phase 2: `backend/modules/autoprompter.py` must contain no `dspy.configure()` calls (configuration-agnostic)
- [Phase 01-01]: dspy==3.1.3 pinned with == (exact) — prevents accidental upgrade to incompatible 3.x version
- [Phase 01-01]: backend/ added as uv workspace member; uv run requires --python 3.11 flag to bypass parent workspace .python-version=3.9 constraint
- [Phase 01-01]: Configuration-agnostic module pattern: AutoPrompter has no dspy.configure() calls — LM configuration belongs in main.py lifespan only
- [Phase 01-scaffold]: Makefile backend/test targets use uv run --python 3.11 to bypass parent workspace .python-version=3.9 constraint
- [Phase 01-scaffold]: README explicitly omits Docker documentation — deferred feature per 01-CONTEXT.md
- [Phase 02-01]: pytest added as dev dependency — was missing from backend/pyproject.toml; required for test execution
- [Phase 02-01]: dspy.context() fixture pattern: yield _lm MUST be inside the with block for LM context to be active during test body
- [Phase 02-01]: Wave 1 tests in RED state by design — test contract established before implementation (02-02 makes them GREEN)
- [Phase 02-02]: type() metaclass factory chosen for dynamic Signature — string Signature("a -> b") cannot carry per-field desc= arguments; desc= is the primary LM field guidance mechanism
- [Phase 02-02]: ChainOfThought built inside forward() not __init__ — spec changes per call at Phase 2; Phase 3 handles caching/reuse
- [Phase 02-02]: Load guard uses Path(state_path).exists() + broad except Exception — prevents FileNotFoundError and corrupt-file propagation on startup
- [Phase 03-01]: No ChatResponse Pydantic model — /chat returns prediction.toDict() as dict[str, Any]; field names vary with dynamic DSPy Signature
- [Phase 03-01]: SettingsConfigDict with env_file=.env — zero deprecation warnings; class Config is pydantic v1 / obsolete
- [Phase 03-01]: get_cors_origins() appends http://localhost:4321 if not already present — guaranteed regardless of ALLOWED_ORIGINS env var
- [Phase 03-02]: broad except Exception → 502 safety net added after specific litellm catches — asyncer thread pool may wrap exceptions
- [Phase 03-02]: dspy.asyncify(instance.forward) wraps bound method per request — never at module import time; state_path=None skips .json load
- [Phase 03-02]: AutoPrompterClass retrieved from request.app.state.autoprompter_class — route files have no direct AutoPrompter import

### Pending Todos

None yet.

### Blockers/Concerns

- Phase 5: `dspy.streamify` API maturity in DSPy 3.1.3 should be verified before implementing REQ-BE-008

## Session Continuity

Last session: 2026-03-02
Stopped at: Completed 03-02-PLAN.md (POST /api/v1/agent + POST /api/v1/chat routes)
Resume file: .planning/phases/03-fastapi-backend/03-02-SUMMARY.md
