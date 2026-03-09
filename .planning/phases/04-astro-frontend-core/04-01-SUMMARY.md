---
phase: 04-astro-frontend-core
plan: 01
subsystem: ui
tags: [typescript, astro, preact, fetch, api-client]

# Dependency graph
requires:
  - phase: 03-fastapi-backend
    provides: POST /api/v1/agent and POST /api/v1/chat endpoints that api.ts wraps
provides:
  - Typed API client (createAgent, sendMessage, ApiError) in frontend/src/lib/api.ts
  - Foundation contract for SpecForm and ChatApp Preact islands
affects:
  - 04-02 (SpecForm island imports createAgent)
  - 04-03 (ChatApp island imports sendMessage)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "apiFetch helper: single private POST wrapper with try/catch for network vs HTTP error distinction"
    - "ApiError class: status is null for network failures, number for HTTP; allows components to branch on err.status"
    - "API_BASE_URL from import.meta.env.PUBLIC_API_URL — Astro exposes PUBLIC_ vars to client"

key-files:
  created: []
  modified:
    - frontend/src/lib/api.ts

key-decisions:
  - "ApiError.status is number | null (null = fetch threw, number = HTTP status code) — components can distinguish 404 session-not-found, 502 LM failure, 504 timeout by checking err.status"
  - "ChatResponse carries index signature [key: string]: unknown — DSPy prediction.toDict() returns dynamic field names beyond agent_output and reasoning"
  - "apiFetch parses error body with .catch(() => ({})) fallback — prevents double-error if error response body is not JSON"

patterns-established:
  - "apiFetch<T>(url, body): generic POST wrapper — reuse for any new endpoints added in Phase 5"
  - "Error body parsing: (data as { error?: string }).error ?? response.statusText — matches backend {error, detail} shape"

requirements-completed:
  - REQ-FE-002
  - REQ-FE-006

# Metrics
duration: 2min
completed: 2026-03-05
---

# Phase 4 Plan 01: API Client Summary

**Typed fetch-based API client with createAgent, sendMessage, and ApiError class — the shared contract for both Preact islands**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-05T12:08:10Z
- **Completed:** 2026-03-05T12:08:49Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Replaced the old `generatePrompt` placeholder with a fully typed client for the two chat-backend endpoints
- ApiError class with `status: number | null` allows Preact islands to branch on 404 (expired session), 502 (LM down), 504 (timeout), or null (offline)
- Private `apiFetch<T>` helper keeps call-sites clean — no raw fetch boilerplate in component code

## Task Commits

Each task was committed atomically:

1. **Task 1: Rewrite api.ts — types, ApiError, createAgent, sendMessage** - `03c51c4` (feat)

**Plan metadata:** to be added with docs commit

## Files Created/Modified

- `frontend/src/lib/api.ts` — Full rewrite: 4 exported interfaces, ApiError class, apiFetch helper, createAgent and sendMessage public functions

## Decisions Made

- `ApiError.status` is `number | null` — null for network failures (fetch threw), number for HTTP error status codes. This allows components to show different UI for "session expired" (404) vs "AI unavailable" (502) vs "offline" (null).
- `ChatResponse` uses `[key: string]: unknown` index signature — DSPy's `prediction.toDict()` returns dynamic field names alongside `agent_output` and `reasoning`.
- Error body parsing uses `.catch(() => ({}))` — prevents a second error if the error response body is not valid JSON.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `frontend/src/lib/api.ts` is complete and type-checks cleanly (0 errors, 0 warnings)
- Wave 2 plans 04-02 (SpecForm island) and 04-03 (ChatApp island) can now import from api.ts
- All 7 required exports present: CreateAgentRequest, CreateAgentResponse, ChatRequest, ChatResponse, ApiError, createAgent, sendMessage

---
*Phase: 04-astro-frontend-core*
*Completed: 2026-03-05*
