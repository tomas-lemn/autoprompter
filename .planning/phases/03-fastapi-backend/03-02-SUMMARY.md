---
phase: 03-fastapi-backend
plan: "02"
subsystem: api
tags: [fastapi, dspy, asyncify, litellm, uuid, routes, sessions]

# Dependency graph
requires:
  - phase: 03-fastapi-backend
    plan: "01"
    provides: schemas.agent (CreateAgentRequest, CreateAgentResponse), schemas.chat (ChatRequest), settings.py
  - phase: 02-dspy-module
    provides: AutoPrompter module with forward() accepting input_description, output_description, mission, agent_input
provides:
  - backend/api/routes/agent.py with POST /api/v1/agent router — UUID session creation
  - backend/api/routes/chat.py with POST /api/v1/chat router — asyncified DSPy execution with error mapping
affects:
  - 03-03 (main.py imports agent.router and chat.router via app.include_router)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - dspy.asyncify(instance.forward) — wrap bound method per request, never synchronously
    - prediction.toDict() for serialization — camelCase, verified dspy 3.1.3 public API
    - litellm exception mapping: Timeout→504, APIConnectionError/ServiceUnavailableError→502, broad except→502
    - app.state.sessions dict access via request.app.state.sessions in route handlers

key-files:
  created:
    - backend/api/routes/agent.py
    - backend/api/routes/chat.py
  modified:
    - backend/api/routes/prompt.py (replaced Phase 1 stub with deprecation docstring)

key-decisions:
  - "broad except Exception → 502 safety net added after specific litellm catches — exceptions may be wrapped by asyncer thread pool"
  - "AutoPrompterClass retrieved from request.app.state.autoprompter_class per request — class ref stored in lifespan (03-03)"
  - "state_path=None passed to AutoPrompter() per request — skips .json load; LM configured globally via lifespan"

patterns-established:
  - "Route pattern: retrieve sessions via request.app.state.sessions — never use module-level globals"
  - "Async DSPy pattern: instance = AutoPrompterClass(state_path=None); async_forward = dspy.asyncify(instance.forward); prediction = await async_forward(...)"
  - "Error response pattern: HTTPException with detail dict {error: str, detail: str} — consistent with Phase 3 error spec"

requirements-completed: [REQ-BE-003, REQ-BE-005]

# Metrics
duration: 1min
completed: 2026-03-02
---

# Phase 3 Plan 02: API Routes Summary

**POST /api/v1/agent (UUID session storage in app.state) and POST /api/v1/chat (dspy.asyncify bound-method wrapping + litellm 502/504 error mapping) implemented as FastAPI routers ready for include_router**

## Performance

- **Duration:** 1 min
- **Started:** 2026-03-02T15:14:10Z
- **Completed:** 2026-03-02T15:15:32Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- POST /api/v1/agent: stores {input_description, output_description, mission} in app.state.sessions keyed by uuid.uuid4() string; returns CreateAgentResponse(session_id)
- POST /api/v1/chat: 404 on unknown session_id, rebuilds AutoPrompter(state_path=None) per request, wraps instance.forward with dspy.asyncify(), maps LMTimeout→504 / APIConnectionError/ServiceUnavailableError→502 / broad Exception→502, returns prediction.toDict()
- prompt.py updated from Phase 1 /generate-prompt stub to deprecation docstring documenting architecture change

## Task Commits

Each task was committed atomically:

1. **Task 1: Create backend/api/routes/agent.py — POST /api/v1/agent** - `9202672` (feat)
2. **Task 2: Create backend/api/routes/chat.py — POST /api/v1/chat with asyncify + error mapping** - `6a3b8d3` (feat)

**Plan metadata:** `(committed below)` (docs: complete plan)

## Files Created/Modified

- `backend/api/routes/agent.py` - POST /api/v1/agent router; uuid4 session creation; stores spec in app.state.sessions
- `backend/api/routes/chat.py` - POST /api/v1/chat router; dspy.asyncify(instance.forward); litellm error mapping; prediction.toDict() response
- `backend/api/routes/prompt.py` - Replaced Phase 1 /generate-prompt stub with deprecation docstring

## Decisions Made

- broad `except Exception` added as safety net (after specific litellm catches): the asyncer thread pool may wrap litellm exceptions in a generic wrapper — a broad catch returning 502 ensures no unhandled errors propagate to the client
- `state_path=None` passed explicitly to `AutoPrompterClass()` per request: skips .json state load since LM is configured globally in lifespan; keeps per-request construction cheap
- `AutoPrompterClass` retrieved from `request.app.state.autoprompter_class` (set by 03-03 main.py lifespan) — route files themselves have no import of AutoPrompter class

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Both routers are ready for `app.include_router()` in main.py (Plan 03-03)
- backend/api/routes/agent.py exports `router` — include with `app.include_router(agent.router)`
- backend/api/routes/chat.py exports `router` — include with `app.include_router(chat.router)`
- app.state.sessions must be initialized to `{}` in lifespan before any requests (03-03 handles this)
- app.state.autoprompter_class must be set to AutoPrompter class in lifespan before /chat requests (03-03 handles this)

---
*Phase: 03-fastapi-backend*
*Completed: 2026-03-02*

## Self-Check: PASSED

- FOUND: backend/api/routes/agent.py
- FOUND: backend/api/routes/chat.py
- FOUND: .planning/phases/03-fastapi-backend/03-02-SUMMARY.md
- FOUND commit: 9202672 (feat(03-02): agent route)
- FOUND commit: 6a3b8d3 (feat(03-02): chat route)
