# autoprompter

`autoprompter` is a browser app for creating structured agents, starting multiple persisted chat sessions per agent, and managing those sessions from a shared home dashboard.

For a screenshot-backed walkthrough of the current UI, see [STATE.md](STATE.md).

## Current Experience

The product now has three user-facing routes:

1. `/` for the shared home dashboard
2. `/agents/new` for the structured agent builder
3. `/chat?session=<id>` for an individual persisted session

The current flow is:

1. Open `/` to review existing agents and recent sessions
2. Create a new agent from `/agents/new`
3. Choose `Chat Now` or `Optimize Agent`
4. Land in the first session for that agent
5. Send the first structured message
6. Receive:
   - a persisted assistant response,
   - persisted reasoning when available,
   - a generated session name for that first chat,
   - and a reusable agent that can start more sessions later
7. Start additional chats for the same agent from either the home dashboard or the chat header

Observed in the current UI:

- `/` is now a dashboard instead of the builder
- Agents are shared across the workspace; there is no tenant or user scoping yet
- Agent cards show mission, schema summaries, optimization status, session count, and a `New Chat` action
- Recent sessions are listed separately with session title, agent name, message count, and last activity
- The builder still uses the four-step wizard for input schema, output schema, mission, and decision
- The builder lives on `/agents/new`
- Creating an agent opens its first session immediately
- Chat history is loaded from PostgreSQL, not from browser local storage
- A session remains `Untitled session` until the first successful user turn is named
- Session names are generated from the agent name plus the first user message
- Optimization is stored on the agent and reused by future sessions for that same agent

## API Shape

The current UX is backed by these endpoints:

1. `POST /api/v1/agents`
   Accepts:
   - `input_fields: AgentField[]`
   - `output_fields: AgentField[]`
   - `mission: string`
   Returns:
   - `agent_id: string`
   - `agent_name?: string`
   - `session_id: string`

2. `POST /api/v1/agents/optimize`
   Accepts:
   - `input_fields: AgentField[]`
   - `output_fields: AgentField[]`
   - `mission: string`
   - `examples: Array<{ agent_input: Record<string, string | number | boolean>, expected_output: Record<string, string | number | boolean> }>`
   Returns:
   - `agent_id: string`
   - `agent_name?: string`
   - `session_id: string`
   - `optimization: { optimizer: "MIPROv2", example_count: number }`

3. `POST /api/v1/agents/{agent_id}/sessions`
   Returns:
   - `session_id: string`

4. `GET /api/v1/home`
   Returns:
   - `agents: AgentSummary[]`
   - `recent_sessions: RecentSessionSummary[]`

5. `GET /api/v1/sessions/{session_id}`
   Returns:
   - `session_id: string`
   - `session_name?: string`
   - `agent: { id, name?, mission, input_fields, output_fields, optimization? }`
   - `messages: Array<{ role, content, reasoning?, created_at? }>`

6. `POST /api/v1/chat`
   Accepts:
   - `session_id: string`
   - `agent_input: Record<string, string | number | boolean>`
   - `model?: string`
   Returns:
   - `output: Record<string, unknown>`
   - `reasoning?: string`
   - `agent_name?: string`
   - `session_name?: string`

## Persistence Model

The backend now persists three normalized concepts:

- `agents` for stable agent definitions and optional optimization metadata
- `agent_sessions` for per-chat session metadata
- `session_messages` for append-only user and assistant history

Existing legacy rows in the old denormalized `agent_sessions` format are backfilled into the normalized schema during migration.

## Stack

- Backend: FastAPI, DSPy, Pydantic, SQLAlchemy, Alembic
- Frontend: Astro, Preact, Tailwind CSS
- Python tooling: `uv`
- Frontend tooling: `pnpm`
- LM provider: OpenRouter
- Database: PostgreSQL

## Repo Structure

```text
autoprompter/
├── backend/
├── frontend/
├── docs/state-images/
├── STATE.md
└── README.md
```

## Setup

1. Copy the environment file:

```bash
cp .env.example .env
```

2. Fill in the required values:

```env
OPENROUTER_API_KEY=...
OPENROUTER_API_BASE=https://openrouter.ai/api/v1
DEFAULT_MODEL=openrouter/google/gemini-3.1-flash-lite-preview
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/autoprompter
PUBLIC_API_URL=http://localhost:8000
ALLOWED_ORIGINS=http://localhost:4321
```

3. Install dependencies:

```bash
make install
```

4. Apply database migrations:

```bash
make migrate
```

## Run Locally

```bash
make backend
make frontend
```

App URLs:

- Frontend: [http://localhost:4321](http://localhost:4321)
- Backend: [http://localhost:8000](http://localhost:8000)
- Health: [http://localhost:8000/health](http://localhost:8000/health)

## Commands

```bash
make install
make backend
make frontend
make test
make migrate
pnpm --dir frontend check
```

Live LM tests are opt-in:

```bash
cd backend
RUN_LIVE_LM_TESTS=1 uv run --python 3.11 pytest
```

PostgreSQL persistence integration tests are opt-in:

```bash
cd backend
TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/autoprompter_test uv run --python 3.11 pytest tests/test_session_store_postgres.py
```

## Verification

This version was re-verified against the running app on March 11, 2026 at `http://localhost:4321`.

Verification completed for:

- backend API tests
- frontend Astro type and diagnostics check
- browser flow for home dashboard, agent creation, first-message session naming, and same-agent `New Chat`

The latest walkthrough and screenshots live in [STATE.md](STATE.md).

## Notes On Historical Docs

`.planning/` still contains earlier builder-first ideas and pre-normalized persistence notes. Treat the running app and current source code as authoritative.
