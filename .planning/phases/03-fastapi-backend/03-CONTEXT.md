# Phase 3: FastAPI Backend — Context

**Gathered:** 2026-03-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Wire the `AutoPrompter` module into a running FastAPI server with two HTTP endpoints: `POST /agent` (create an agent session from a spec) and `POST /chat` (send a message to the agent and receive its response). Health check remains. All DSPy calls use `dspy.asyncify()`. CORS configured from environment. Structured JSON errors throughout.

**Roadmap deviation:** The original roadmap described `POST /api/v1/generate-prompt → {agent_prompt}`. This phase replaces that with a two-endpoint chat architecture based on the Phase 2 discuss-phase decision ("i/o desc + mission = base agent → chat with it directly").

</domain>

<decisions>
## Implementation Decisions

### Endpoint architecture
- **Skip `/generate-prompt` entirely** — that endpoint is NOT implemented in this phase
- **`POST /api/v1/agent`** — creates an agent session from a spec; returns `{session_id: str}`
- **`POST /api/v1/chat`** — sends a message to a session's agent; returns the full DSPy prediction
- **`GET /health`** — existing endpoint stays; `dspy_loaded` reflects whether the AutoPrompter is importable

### POST /api/v1/agent — request/response
Request body:
```json
{
  "input_description": "string — what the agent receives as input",
  "output_description": "string — what the agent produces",
  "mission": "string — what the agent does"
}
```
Response:
```json
{
  "session_id": "uuid-string"
}
```

### POST /api/v1/chat — request/response
Request body:
```json
{
  "session_id": "string",
  "agent_input": "string — the user's message to the agent"
}
```
Response:
```json
{
  "agent_output": "string",
  "reasoning": "string",
  ... (all DSPy Prediction fields serialized)
}
```
Full DSPy Prediction is serialized — all fields present in the response, not just `agent_output`.

### Session storage
- In-memory dict on the server: `{session_id (str): spec_dict}`
- Spec dict stored: `{input_description, output_description, mission}`
- On each `/chat` call: rebuild `AutoPrompter` from spec (cheap — no IO until `forward()`)
- Sessions live until server restart (no TTL, no explicit cleanup endpoint for now)
- Unknown `session_id` → HTTP 404 `{"error": "session not found"}`

### Conversation history
- Single-turn only — one `agent_input` in, one response out
- Server is stateless per message — no history stored server-side
- Frontend will manage history display (Phase 4)

### AutoPrompter initialization
- `AutoPrompter` class imported at startup; instance NOT pre-created globally
- `app.state.autoprompter_class = AutoPrompter` (the class, not an instance)
- `dspy.configure(lm=lm)` called once in lifespan with OpenRouter
- Per `/chat` call: fresh `AutoPrompter()` instance built, then `dspy.asyncify(instance.forward)` called
- Session dict stores spec only; AutoPrompter rebuilt per request (Phase 5 can optimize)

### dspy.asyncify()
- All DSPy `forward()` calls wrapped with `dspy.asyncify()` — never called synchronously in async routes
- `async_max_workers=4` (from REQ-BE-003)

### CORS
- `CORSMiddleware` from fastapi
- Origins from `ALLOWED_ORIGINS` env var (comma-separated)
- `http://localhost:4321` always included as dev origin

### Error handling
- HTTP 422 — invalid/empty request body (FastAPI handles automatically via Pydantic)
- HTTP 404 — unknown `session_id` in `/chat`
- HTTP 502 — LM API failure (OpenRouter returns error)
- HTTP 504 — LM timeout
- All errors return JSON: `{"error": "...", "detail": "..."}`

### Claude's Discretion
- Session ID generation (UUID4 recommended)
- Lifespan pattern implementation details
- OpenRouter LM initialization in lifespan
- Exact Pydantic schema field names and validators
- Test structure for Phase 3 endpoints

</decisions>

<specifics>
## Specific Ideas

- This is a personal tool — in-memory session dict is appropriate; no Redis needed
- The two-step API (create agent, then chat) maps naturally to the UI flow: user fills spec form → gets taken to chat screen
- `dspy.asyncify()` wraps the `forward()` method, not the class — `dspy.asyncify(instance.forward)` returns a coroutine callable

</specifics>

<deferred>
## Deferred Ideas

- **`DELETE /agent/{session_id}`** — explicit session cleanup. Not needed for personal tool; deferred until multi-user scenario.
- **Session TTL / expiry** — sessions currently live forever (until restart). Add max-age TTL in Phase 5 or later.
- **Multi-turn conversation history** — server-side history storage. Deferred; single-turn is sufficient for Phase 3/4.
- **`/generate-prompt` endpoint** — original roadmap endpoint replaced by chat architecture. May never be needed.
- **Model selector per session** — REQ-BE-007 (Phase 5): `dspy.context(lm=...)` override per `/chat` request.
- **ROADMAP UPDATE REQUIRED** — Phase 3 success criteria in ROADMAP.md reference `POST /generate-prompt`. These should be updated to match the chat architecture before Phase 3 plans are created.

</deferred>

---

*Phase: 03-fastapi-backend*
*Context gathered: 2026-03-02*
