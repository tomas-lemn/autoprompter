---
phase: 03-fastapi-backend
plan: "01"
subsystem: api
tags: [pydantic-settings, fastapi, pydantic, settings, schemas, cors]

# Dependency graph
requires:
  - phase: 02-dspy-module
    provides: AutoPrompter module (configuration-agnostic) that route handlers will import
provides:
  - backend/settings.py with Settings (pydantic-settings v2) and get_cors_origins()
  - backend/schemas/agent.py with CreateAgentRequest, CreateAgentResponse
  - backend/schemas/chat.py with ChatRequest
  - data contract layer for all Phase 3 route implementations
affects:
  - 03-02 (agent/chat route files import from schemas.agent and schemas.chat)
  - 03-03 (main.py imports settings and uses settings.get_cors_origins())

# Tech tracking
tech-stack:
  added: []
  patterns:
    - pydantic-settings v2 SettingsConfigDict pattern (not deprecated class Config)
    - get_cors_origins() always guarantees http://localhost:4321 in list
    - ChatResponse deliberately omitted — chat returns dict[str, Any] from Prediction.toDict()

key-files:
  created:
    - backend/settings.py
    - backend/schemas/agent.py
    - backend/schemas/chat.py
  modified:
    - backend/schemas/prompt.py (replaced with deprecation stub)

key-decisions:
  - "No ChatResponse Pydantic model — /chat endpoint returns prediction.toDict() as dict[str, Any]; field names depend on dynamic DSPy Signature"
  - "get_cors_origins() appends http://localhost:4321 if not already present — always guaranteed regardless of ALLOWED_ORIGINS env var"
  - "SettingsConfigDict with env_file=.env — zero deprecation warnings; class Config pattern is pydantic v1 / obsolete"

patterns-established:
  - "Settings pattern: from settings import settings — module-level singleton instantiated at import time"
  - "Schema pattern: from schemas.agent import CreateAgentRequest, CreateAgentResponse — separate files per endpoint group"

requirements-completed: [REQ-BE-004]

# Metrics
duration: 1min
completed: 2026-03-02
---

# Phase 3 Plan 01: Settings and Schemas Summary

**pydantic-settings v2 Settings class with get_cors_origins() and three Pydantic schemas (CreateAgentRequest, CreateAgentResponse, ChatRequest) forming the configuration and data contract layer for the FastAPI backend**

## Performance

- **Duration:** 1 min
- **Started:** 2026-03-02T15:09:34Z
- **Completed:** 2026-03-02T15:10:48Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments

- Settings class using SettingsConfigDict (pydantic-settings v2) with OPENROUTER_API_KEY, DEFAULT_MODEL, ALLOWED_ORIGINS; get_cors_origins() always includes http://localhost:4321
- CreateAgentRequest (input_description, output_description, mission) and CreateAgentResponse (session_id) schemas for POST /api/v1/agent
- ChatRequest (session_id, agent_input) schema for POST /api/v1/chat — no ChatResponse model (dict[str, Any] return preserves dynamic DSPy Signature fields)
- prompt.py replaced with deprecation stub documenting the superseded /generate-prompt architecture

## Task Commits

Each task was committed atomically:

1. **Task 1: Create backend/settings.py with pydantic-settings v2** - `58d055c` (feat)
2. **Task 2: Create backend/schemas/agent.py and backend/schemas/chat.py; clear prompt.py placeholder** - `b95b8f5` (feat)

**Plan metadata:** `(committed below)` (docs: complete plan)

## Files Created/Modified

- `backend/settings.py` - Settings class (BaseSettings, SettingsConfigDict), get_cors_origins(), module-level settings singleton
- `backend/schemas/agent.py` - CreateAgentRequest (3 required str fields) + CreateAgentResponse (session_id)
- `backend/schemas/chat.py` - ChatRequest (session_id + agent_input); no ChatResponse (chat returns dict)
- `backend/schemas/prompt.py` - Replaced with deprecation stub documenting Phase 3 architecture change

## Decisions Made

- No ChatResponse model: the /chat endpoint returns `prediction.toDict()` whose field names vary with the dynamic DSPy Signature — a fixed Pydantic response_model would reject valid prediction fields
- get_cors_origins() guarantees http://localhost:4321 is always in the list, even if it is already set in ALLOWED_ORIGINS (no duplicate because it checks first)
- prompt.py kept as a file (not deleted) to avoid any import errors during the transition; it contains only a docstring

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Settings and schema layer complete; Plan 02 (route implementations) can import from settings and schemas immediately
- backend/schemas/agent.py exports CreateAgentRequest, CreateAgentResponse for agent.py route
- backend/schemas/chat.py exports ChatRequest for chat.py route
- backend/settings.py exports settings singleton for main.py lifespan and CORS middleware

---
*Phase: 03-fastapi-backend*
*Completed: 2026-03-02*
