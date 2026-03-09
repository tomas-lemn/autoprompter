# autoprompter

`autoprompter` is a browser app for defining a structured AI agent, creating a session for it, and chatting with that agent through typed input fields.

This README documents the product as it exists in the UI today. For a screenshot-backed walkthrough, see [STATE.md](STATE.md).

## Current Experience

The app has two user-facing screens:

1. Agent creation at `/`
2. Session chat at `/chat?session=<id>`

The current flow is:

1. Define structured input fields
2. Define structured output fields
3. Enter the agent mission
4. Create the agent
5. Land in chat with a pending agent-name placeholder
6. Fill the structured chat form and send a request
7. Review the generated agent name, structured response, optional reasoning, and local session history

Observed in the current UI:

- The creation flow is a three-step wizard with schema editors for steps 1 and 2
- Each schema field includes `name`, `type`, and `description`
- Supported field types are `string`, `number`, and `boolean`
- A `Quick Finish` shortcut is available during the creation flow
- Agent names are generated from the mission on the first successful chat request
- Chat uses a dynamic form generated from the input schema instead of a freeform textarea
- New chat sessions show `Generating agent name...` until the first chat response returns the generated label
- After the first message, chat keeps a compact agent banner with the generated name and mission
- Responses render as structured field/value cards
- A history drawer is available from both the creation and chat screens
- Sessions are stored in backend memory and local history is stored in the browser

## API Shape

The UX is backed by a two-step API:

1. `POST /api/v1/agent`
   Accepts:
   - `input_fields: AgentField[]`
   - `output_fields: AgentField[]`
   - `mission: string`
2. `POST /api/v1/chat`
   Accepts:
   - `session_id: string`
   - `agent_input: Record<string, string | number | boolean>`

`POST /api/v1/chat` returns a stable response shape:

- `output: Record<string, unknown>`
- `reasoning?: string`
- `agent_name?: string`

Sessions are in-memory only. If the backend restarts, active chat URLs can expire. The frontend preserves the last schema in localStorage so the user can recreate the agent without starting from scratch.

## Stack

- Backend: FastAPI, DSPy, Pydantic
- Frontend: Astro, Preact, Tailwind CSS
- Python tooling: `uv`
- Frontend tooling: `pnpm`
- LM provider: OpenRouter

## Repo Structure

```text
autoprompter/
├── backend/
├── frontend/
├── notebooks/
├── .planning/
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
PUBLIC_API_URL=http://localhost:8000
ALLOWED_ORIGINS=http://localhost:4321
```

3. Install dependencies:

```bash
make install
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
pnpm --dir frontend check
```

Live LM tests are opt-in:

```bash
cd backend
RUN_LIVE_LM_TESTS=1 uv run --python 3.11 pytest
```

## Verification

The current UX was re-verified against the running app on March 9, 2026 at `http://localhost:4321`. The latest walkthrough and screenshots live in [STATE.md](STATE.md).

## Notes On Historical Docs

`.planning/` contains useful implementation history, but some entries describe earlier designs, including the pre-structured input/output flow. Treat the live app and source code as authoritative.
