---
phase: 05-optional-features
plan: 02
subsystem: api
tags: [dspy, fastapi, pydantic, typescript, model-selection, per-request-lm]

# Dependency graph
requires:
  - phase: 05-01
    provides: Wave 0 test scaffolds establishing model field contract
  - phase: 03-fastapi-backend
    provides: chat route with dspy.context(lm=lm) pattern
provides:
  - ChatRequest Pydantic schema with optional model field (str | None = None)
  - Per-request dspy.LM override via body.model branch in chat route
  - TypeScript api.ts interfaces with model?: string on both CreateAgentRequest and ChatRequest
affects: [05-03-streaming, frontend-model-selector]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Per-request LM override: if body.model branch constructs dspy.LM then passed into existing dspy.context() block
    - Optional schema fields: Pydantic model: str | None = None with TypeScript model?: string counterpart

key-files:
  created: []
  modified:
    - backend/schemas/chat.py
    - backend/api/routes/chat.py
    - frontend/src/lib/api.ts

key-decisions:
  - "Per-request LM uses settings.openrouter_api_key + settings.openrouter_api_base with cache=False — matches default LM construction pattern"
  - "No dspy.configure() calls added — per-request override is purely via dspy.context(lm=lm) block that already existed"
  - "Wave 0 tests passed GREEN prior to explicit field addition due to Pydantic v2 extra=ignore — explicit model field still added for schema clarity and contract enforcement"

patterns-established:
  - "Per-request LM override: if body.model branch before dspy.context, no changes to the with block"

requirements-completed: [REQ-BE-007]

# Metrics
duration: 5min
completed: 2026-03-05
---

# Phase 05 Plan 02: Per-Request LM Override Summary

**Optional model field added to ChatRequest (Pydantic + TypeScript), with thread-safe per-request dspy.LM override via existing dspy.context() pattern**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-03-05T12:00:00Z
- **Completed:** 2026-03-05T12:05:00Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Added `model: str | None = None` to ChatRequest Pydantic schema
- Added `from settings import settings` import and `if body.model:` branch to chat route constructing per-request `dspy.LM`
- Extended `CreateAgentRequest` and `ChatRequest` TypeScript interfaces with `model?: string`
- Wave 0 tests (test_chat_model_field_optional, test_chat_with_model_field) confirmed GREEN

## Task Commits

Each task was committed atomically:

1. **Task 1: Add model field to ChatRequest and implement per-request LM override** - `bac9afe` (feat)
2. **Task 2: Extend api.ts types with optional model field** - `d333302` (feat)

## Files Created/Modified
- `backend/schemas/chat.py` - Added `model: str | None = None` field to ChatRequest
- `backend/api/routes/chat.py` - Added settings import and if body.model branch before dspy.context
- `frontend/src/lib/api.ts` - Added `model?: string` to both CreateAgentRequest and ChatRequest interfaces

## Decisions Made
- Per-request LM constructed using `settings.openrouter_api_key + settings.openrouter_api_base + cache=False` — mirrors app startup LM construction, consistent configuration
- No dspy.configure() calls — the per-request override flows entirely through the existing `dspy.context(lm=lm)` block, preserving thread safety
- Wave 0 tests were already passing (Pydantic v2 extra=ignore behavior documented in 05-01 STATE.md), but explicit field added to properly establish schema contract

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- `test_chat_live_lm_returns_prediction` failed due to OpenRouter rate limiting (429) — this is a pre-existing live LM test infrastructure issue, not related to 05-02 changes. The test is marked `@pytest.mark.skipif(not OPENROUTER_API_KEY)` but OPENROUTER_API_KEY was set in environment. All 10 non-live tests pass.

## User Setup Required

None - no external service configuration required for this plan.

## Next Phase Readiness
- REQ-BE-007 complete: model field flows end-to-end from frontend TypeScript types through Pydantic schema to per-request dspy.LM override
- Ready for 05-03 (streaming) or frontend model selector UI that reads available models and passes model slug to createAgent/sendMessage

---
*Phase: 05-optional-features*
*Completed: 2026-03-05*

## Self-Check: PASSED

- FOUND: backend/schemas/chat.py
- FOUND: backend/api/routes/chat.py
- FOUND: frontend/src/lib/api.ts
- FOUND: 05-02-SUMMARY.md
- FOUND: commit bac9afe (Task 1)
- FOUND: commit d333302 (Task 2)
