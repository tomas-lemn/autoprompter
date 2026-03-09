# Roadmap: autoprompter

## Overview

Build a single-user web interface for DSPy-powered agent prompt generation. Starting from a monorepo skeleton, the project establishes the DSPy module in isolation, wraps it in a FastAPI HTTP layer, surfaces it through an Astro/Preact frontend, then adds optional quality-of-life features. Each phase delivers a independently testable artifact before the next phase begins.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Scaffold** - Monorepo structure, toolchain config, env secrets hygiene
- [ ] **Phase 2: DSPy Module** - AutoPrompter class built and tested offline, notebook-sync protocol established
- [x] **Phase 3: FastAPI Backend** - HTTP endpoints, asyncify, CORS, structured error handling (completed 2026-03-02)
- [x] **Phase 4: Astro Frontend Core** - P1 user interaction loop wired to live backend (completed 2026-03-05)
- [x] **Phase 5: Optional Features** - P2 enhancements and end-to-end smoke test (completed 2026-03-05)

## Phase Details

### Phase 1: Scaffold
**Goal**: Developer can run both servers locally from a clean monorepo with secrets correctly separated from code
**Depends on**: Nothing (first phase)
**Requirements**: REQ-INFRA-001, REQ-INFRA-002, REQ-INFRA-003, REQ-INFRA-004, REQ-INFRA-005, REQ-SYNC-001
**Success Criteria** (what must be TRUE):
  1. `uv run uvicorn` starts the backend server without errors
  2. `pnpm dev` starts the Astro dev server without errors
  3. `.env` is in `.gitignore` and `.env.example` is committed with all required key names
  4. `backend/modules/autoprompter.py` exists as an importable file (not a notebook cell), establishing the sync protocol
  5. `pyproject.toml` pins `dspy==3.1.3`; `package.json` targets Astro 5.x
**Plans**: 3 plans

Plans:
- [ ] 01-01-PLAN.md — Backend scaffold: uv project, backend layer structure, .env.example/.gitignore
- [x] 01-02-PLAN.md — Frontend scaffold: Astro 5.x + @astrojs/preact, src/lib/api.ts placeholder
- [ ] 01-03-PLAN.md — Integration glue: Makefile targets, README setup section, smoke test both servers

### Phase 2: DSPy Module
**Goal**: AutoPrompter module runs correctly as a standalone Python call with no HTTP layer involved
**Depends on**: Phase 1
**Requirements**: REQ-SYNC-002, REQ-SYNC-003
**Success Criteria** (what must be TRUE):
  1. `program = AutoPrompter(); result = program(intention="...")` returns a non-empty string when called directly in Python
  2. `backend/modules/autoprompter.py` contains no `dspy.configure()` calls (configuration-agnostic)
  3. Compiled DSPy state can be saved from the notebook with `program.save("autoprompter.json")` and loaded by the module at startup
  4. `pytest backend/tests/test_autoprompter.py` passes without starting a server
**Plans**: 2 plans

Plans:
- [x] 02-01-PLAN.md — Test scaffold: conftest.py configured_lm fixture + test_autoprompter.py test suite (RED state)
- [x] 02-02-PLAN.md — Module implementation: replace autoprompter.py placeholder with dynamic Signature + ChainOfThought + save/load wiring

### Phase 3: FastAPI Backend
**Goal**: Running API server exposes a two-endpoint chat architecture: create an agent session from a spec, then chat with it
**Depends on**: Phase 2
**Requirements**: REQ-BE-002, REQ-BE-003, REQ-BE-004, REQ-BE-005, REQ-BE-006
**Success Criteria** (what must be TRUE):
  1. `POST /api/v1/agent` with `{input_description, output_description, mission}` returns `{session_id}` (curl or httpx)
  2. `POST /api/v1/chat` with `{session_id, agent_input}` returns a JSON object with `agent_output` and all DSPy Prediction fields
  3. `POST /api/v1/chat` with unknown `session_id` returns HTTP 404 `{"error": "session not found"}`
  4. `GET /health` returns `{"status": "ok", "dspy_loaded": true}` when AutoPrompter is importable
  5. All DSPy calls use `dspy.asyncify()` — no synchronous DSPy calls in async routes
  6. CORS headers present, origins from `ALLOWED_ORIGINS` env var; `http://localhost:4321` always included
  7. A bad/empty request body returns 422; LM API failure returns 502; LM timeout returns 504
**Plans**: 3 plans
**Note**: `/generate-prompt` endpoint from original roadmap replaced by two-step chat architecture (03-CONTEXT.md)

Plans:
- [ ] 03-01-PLAN.md — Settings + Schemas: pydantic-settings v2 Settings class, CreateAgentRequest/Response, ChatRequest schemas
- [ ] 03-02-PLAN.md — Route implementations: POST /api/v1/agent (session creation) + POST /api/v1/chat (asyncify + error mapping)
- [ ] 03-03-PLAN.md — App assembly + integration tests: main.py (lifespan + CORS + health + routers), conftest.py + test_api.py

### Phase 4: Astro Frontend Core
**Goal**: Users can fill an agent spec form and chat with the agent through a two-page browser interface wired to the live backend
**Depends on**: Phase 3
**Requirements**: REQ-FE-001, REQ-FE-002, REQ-FE-003, REQ-FE-004, REQ-FE-005, REQ-FE-006
**Success Criteria** (what must be TRUE):
  1. User fills three-textarea spec form (input_description, output_description, mission) and clicks Create Agent; button disables and shows "Creating…" spinner while POST /agent is in flight
  2. On success, browser navigates to /chat?session=<uuid> where the user can send messages and see chat bubbles
  3. Agent responses show agent_output as primary bubble content; reasoning is available via collapsible "Show reasoning" toggle
  4. When the backend returns an error, a human-readable dismissible toast appears (404 → "Session expired", 502 → "AI model unavailable", 504 → "Request timed out")
  5. Navigating to /chat without a session param redirects to / automatically
  6. No API key or backend secret appears in the browser bundle
**Plans**: 3 plans

Plans:
- [ ] 04-01-PLAN.md — API client rewrite: api.ts with createAgent(), sendMessage(), ApiError class
- [ ] 04-02-PLAN.md — Spec form: SpecForm.tsx island + index.astro page shell
- [ ] 04-03-PLAN.md — Chat UI: ChatApp.tsx island + chat.astro page shell

### Phase 5: Optional Features
**Goal**: P2 quality-of-life enhancements are available and the end-to-end flow is verified smoke-tested
**Depends on**: Phase 4
**Requirements**: REQ-FE-007, REQ-FE-008, REQ-FE-009, REQ-BE-007
**Success Criteria** (what must be TRUE):
  1. Previous intention/prompt pairs persist across browser refreshes (localStorage, last 20 entries) and can be recalled
  2. User can download the current generated prompt as a `.txt` file from the browser
  3. User can select a model from a dropdown; the chosen model is sent to the backend and used for that request
  4. Full end-to-end smoke test passes: intention submitted in browser, prompt displayed, copy works, error state triggers on bad input, no API key visible in browser devtools
**Plans**: 5 plans

Plans:
- [ ] 05-01-PLAN.md — Wave 0 test scaffolds: test_api.py model field tests + smoke_test.sh + SMOKE_CHECKLIST.md
- [ ] 05-02-PLAN.md — Backend model param: ChatRequest model field + dspy.context LM override + api.ts type extensions
- [ ] 05-03-PLAN.md — SpecForm island: model selector + history save + recreate restore + HistoryDrawer component
- [ ] 05-04-PLAN.md — ChatApp island: history restore + export + recreate agent flow + drawer
- [ ] 05-05-PLAN.md — Final verification: backend tests + smoke test + SMOKE_CHECKLIST manual review

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Scaffold | 1/3 | In progress | - |
| 2. DSPy Module | 2/2 | Complete | 2026-03-02 |
| 3. FastAPI Backend | 3/3 | Complete    | 2026-03-04 |
| 4. Astro Frontend Core | 3/3 | Complete   | 2026-03-05 |
| 5. Optional Features | 5/5 | Complete   | 2026-03-05 |
