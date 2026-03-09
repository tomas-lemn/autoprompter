---
phase: 05-optional-features
plan: 01
subsystem: testing
tags: [pytest, curl, smoke-test, pydantic, tdd, wave-0]

# Dependency graph
requires:
  - phase: 03-fastapi-backend
    provides: POST /api/v1/chat endpoint with ChatRequest schema and 404 session handling

provides:
  - Wave 0 pytest test contract for optional ChatRequest.model field (test_chat_model_field_optional, test_chat_with_model_field)
  - Curl-based backend smoke test script (smoke_test.sh) covering health, agent creation, chat 404, model field acceptance
  - Manual frontend verification checklist (SMOKE_CHECKLIST.md) for all Phase 5 features

affects:
  - 05-02 (adds model field to ChatRequest — tests go GREEN)
  - 05-03 (history drawer features verified via SMOKE_CHECKLIST.md)
  - 05-04 (session-expired/recreate and export features verified via SMOKE_CHECKLIST.md)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Wave 0 TDD: tests written before implementation to establish contract; Pydantic v2 extra=ignore means model field accepted even without explicit field definition
    - Smoke test pattern: bash + curl + python3 -c for lightweight backend verification without pytest overhead

key-files:
  created:
    - smoke_test.sh
    - SMOKE_CHECKLIST.md
  modified:
    - backend/tests/test_api.py

key-decisions:
  - "Pydantic v2 default behavior (extra=ignore) means Wave 0 tests pass GREEN immediately — ChatRequest accepts unknown model field without explicit field definition; tests still establish the contract"
  - "smoke_test.sh does NOT start the backend — prerequisite documented in script header; avoids complexity of process management in shell script"
  - "SMOKE_CHECKLIST.md covers all 5 Phase 5 feature areas: model selector, history drawer (both pages), session-expired recreate, export, security"

patterns-established:
  - "Wave 0 test comment block: # Wave 0: RED until 05-02 adds model field to ChatRequest — marks tests intended to transition GREEN with implementation plan"

requirements-completed:
  - REQ-BE-007

# Metrics
duration: 2min
completed: 2026-03-05
---

# Phase 5 Plan 01: Wave 0 Test Scaffolds and Smoke Test Infrastructure Summary

**Wave 0 pytest contracts for ChatRequest.model field plus curl smoke test and frontend manual checklist covering all Phase 5 features**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-05T11:55:33Z
- **Completed:** 2026-03-05T11:57:04Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- Added two Wave 0 pytest tests (`test_chat_model_field_optional`, `test_chat_with_model_field`) establishing the contract that ChatRequest.model is optional — both return 404 (not 422) for unknown session
- Created `smoke_test.sh` at repo root: executable curl-based backend smoke test covering health check, agent creation, unknown-session 404, model:null acceptance, and model string acceptance
- Created `SMOKE_CHECKLIST.md` at repo root: comprehensive manual frontend checklist with 6 sections covering model selector, history drawer (spec form + chat pages), session-expired/recreate, export conversation, and security/no key leak

## Task Commits

1. **Task 1: Wave 0 test cases for ChatRequest model field** - `19869ea` (test)
2. **Task 2: smoke_test.sh and SMOKE_CHECKLIST.md** - `2dc6125` (chore)

## Files Created/Modified

- `backend/tests/test_api.py` - Added `test_chat_model_field_optional` and `test_chat_with_model_field` after existing chat tests; Wave 0 comment block above both
- `smoke_test.sh` - Executable curl-based backend smoke test for all Phase 5 backend contract points
- `SMOKE_CHECKLIST.md` - Manual frontend checklist for Phase 5 features with per-feature checkbox lists

## Decisions Made

- Pydantic v2's default `extra='ignore'` behavior means the new tests pass immediately (GREEN) even though ChatRequest has no explicit `model` field. The tests still establish the contract: submitting `model: null` or `model: "string"` must not produce 422. The plan anticipated RED state based on Pydantic v1 / `extra='forbid'` behavior — this deviation is harmless and the tests serve their purpose.
- Smoke test script does not manage backend process lifecycle — documented clearly in header. This avoids portability issues with process management across different shell environments.

## Deviations from Plan

### Auto-fixed Issues

None — the Pydantic v2 extra=ignore behavior difference from the plan's expectation is a benign observation, not a bug. The tests pass with the correct assertions (404 not 422). No code was modified beyond the plan spec.

## Issues Encountered

The plan expected Wave 0 tests to be RED (fail with 422) because Pydantic would reject unknown fields. In practice, Pydantic v2 uses `extra='ignore'` by default, so unknown fields including `model` are silently accepted — the tests returned 404 (correct contract behavior) immediately. This is a correct GREEN state: the tests verify what the plan intended (model field not rejected), just without the intermediate RED phase.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Wave 0 test contracts are established in `backend/tests/test_api.py`
- When 05-02 adds `model: str | None = None` to `ChatRequest`, the tests remain GREEN (no schema change needed for existing passing behavior)
- `smoke_test.sh` is ready for use when backend is running
- `SMOKE_CHECKLIST.md` is ready for manual verification after all Phase 5 features are implemented

---
*Phase: 05-optional-features*
*Completed: 2026-03-05*
