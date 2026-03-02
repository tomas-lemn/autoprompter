---
phase: 02-dspy-module
plan: 01
subsystem: testing
tags: [pytest, dspy, openrouter, conftest, fixtures, wave1]

# Dependency graph
requires:
  - phase: 01-scaffold
    provides: backend/tests/conftest.py placeholder, backend/modules/autoprompter.py placeholder, pytest configured in pyproject.toml

provides:
  - configured_lm pytest fixture scoped via dspy.context() in backend/tests/conftest.py
  - 6-test Wave 1 scaffold in backend/tests/test_autoprompter.py covering REQ-SYNC-002 and REQ-SYNC-003
  - pytest installed as dev dependency in backend pyproject.toml

affects:
  - 02-02 (implement AutoPrompter module — these tests define the contract it must satisfy)

# Tech tracking
tech-stack:
  added:
    - pytest==9.0.2 (dev dependency — was missing from pyproject.toml)
  patterns:
    - dspy.context(lm=...) for test isolation — yield inside with block (prevents Pitfall 6)
    - @pytest.mark.skipif(not OPENROUTER_API_KEY, reason=...) for LM-dependent tests
    - Static source inspection via inspect.getsource() for REQ-SYNC-003 enforcement

key-files:
  created:
    - backend/tests/test_autoprompter.py
  modified:
    - backend/tests/conftest.py
    - backend/pyproject.toml
    - backend/modules/autoprompter.py

key-decisions:
  - "pytest added as dev dependency — was not in pyproject.toml; required for test execution"
  - "autoprompter.py docstring updated to remove 'dspy.configure(' substring — placeholder docstring caused false positive in REQ-SYNC-003 source inspection test"
  - "Tests in RED/SKIP state by design — Wave 1 establishes contract; Wave 2 (plan 02-02) makes them GREEN"

patterns-established:
  - "Wave 1 TDD: write test contract first (RED state), implement in Wave 2 (GREEN state)"
  - "dspy.context() fixture pattern: yield _lm MUST be inside the with block, not after it"
  - "Source inspection for configuration-agnostic enforcement: inspect.getsource() + string assertion"

requirements-completed:
  - REQ-SYNC-002
  - REQ-SYNC-003

# Metrics
duration: 3min
completed: 2026-02-27
---

# Phase 2 Plan 01: AutoPrompter Test Scaffold Summary

**pytest conftest with dspy.context() configured_lm fixture + 6-test Wave 1 contract covering REQ-SYNC-002 (save/load) and REQ-SYNC-003 (no configure calls)**

## Performance

- **Duration:** 3 min
- **Started:** 2026-02-27T12:50:31Z
- **Completed:** 2026-02-27T12:53:42Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments

- `configured_lm` pytest fixture written with `yield _lm` inside `with dspy.context(lm=_lm):` block — thread-safe, no global state mutation
- 6-test Wave 1 scaffold created covering all Phase 2 requirements (REQ-SYNC-002, REQ-SYNC-003)
- Tests in correct RED/SKIP state: `test_autoprompter_no_configure_calls` PASSES; 5 others FAIL (placeholder lacks `state_path` param) — Wave 2 will make them GREEN

## Task Commits

Each task was committed atomically:

1. **Task 1: Add configured_lm fixture to conftest.py** - `1946bea` (feat)
2. **Task 2: Create test_autoprompter.py with full test suite** - `91e8260` (test)

**Plan metadata:** (created below)

## Files Created/Modified

- `backend/tests/conftest.py` - Replaced Phase 1 placeholder with `configured_lm` fixture using `dspy.context()`
- `backend/tests/test_autoprompter.py` - 6-test Wave 1 scaffold (REQ-SYNC-002 save/load + REQ-SYNC-003 no-configure + Phase 2 forward pass success criteria)
- `backend/pyproject.toml` - Added `pytest==9.0.2` as dev dependency
- `backend/modules/autoprompter.py` - Docstring fix: removed `dspy.configure(` substring to prevent false positive in source inspection test

## Decisions Made

- pytest added as dev dependency because it was missing from `pyproject.toml` — test infrastructure incomplete without it
- autoprompter.py placeholder docstring reworded so the string `dspy.configure(` does not appear in the source, preventing a false positive in `test_autoprompter_no_configure_calls`
- RED/SKIP state is correct for Wave 1 — these tests define the observable behaviors that plan 02-02 must satisfy

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] pytest not installed as dev dependency**
- **Found during:** Task 1 (conftest.py verification)
- **Issue:** `pytest` was not in `backend/pyproject.toml` dev dependencies; `uv run --python 3.11 python -m pytest` failed with "No module named pytest"
- **Fix:** Ran `/Users/tomasgaleano/.local/bin/uv add --dev pytest --python 3.11` — added pytest==9.0.2 to pyproject.toml
- **Files modified:** `backend/pyproject.toml`
- **Verification:** pytest collection succeeds, 6 tests collected
- **Committed in:** `1946bea` (Task 1 commit)

**2. [Rule 1 - Bug] False positive in REQ-SYNC-003 source inspection test**
- **Found during:** Task 2 (running full test suite)
- **Issue:** `test_autoprompter_no_configure_calls` uses `inspect.getsource()` to check for `dspy.configure(` in the module source. The Phase 1 placeholder docstring contained the string "no dspy.configure() calls" — which contains `dspy.configure(` — causing the assertion to fail even though there are no actual configure calls in the code.
- **Fix:** Updated the docstring in `backend/modules/autoprompter.py` to say "LM is configured externally in main.py lifespan only (REQ-SYNC-003)" instead of "no dspy.configure() calls"
- **Files modified:** `backend/modules/autoprompter.py`
- **Verification:** `test_autoprompter_no_configure_calls` now PASSES as required by plan must_haves
- **Committed in:** `91e8260` (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 bug)
**Impact on plan:** Both auto-fixes required for correct test scaffold. No scope creep. pytest installation was an infrastructure gap; docstring fix was a false-positive in the static analysis test.

## Issues Encountered

- `uv run ... pytest` fails because pytest is not in PATH; resolved using `python -m pytest` via the uv-managed venv. The Makefile targets (Phase 1) should use `python -m pytest` — noted as a pre-existing pattern concern but out of scope for this plan.

## User Setup Required

None — no external service configuration required for this plan. Tests require `OPENROUTER_API_KEY` env var for LM-dependent tests, but those are guarded with `@pytest.mark.skipif` and will SKIP cleanly when the key is absent.

## Next Phase Readiness

- Test contract established: 6 tests define exact behaviors plan 02-02 must satisfy
- `configured_lm` fixture ready for use in all Phase 2 tests
- Plan 02-02 (AutoPrompter module implementation) can proceed — it must make 5 RED tests GREEN

## Self-Check: PASSED

All files verified present. All task commits verified in git history.

---
*Phase: 02-dspy-module*
*Completed: 2026-02-27*
