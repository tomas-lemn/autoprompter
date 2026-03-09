# autoprompter

`autoprompter` is a browser app for defining a lightweight AI agent in three steps, then chatting with that agent in a dedicated session.

This README documents the product as it exists in the UI today. For a screenshot-backed walkthrough, see [STATE.md](STATE.md).

## Current User Experience

The current app has two screens:

1. Agent creation at `/`
2. Session chat at `/chat?session=<id>`

The main flow is:

1. Enter an input description
2. Enter an output description
3. Enter a mission
4. Create the agent
5. Chat with it immediately in the browser

Observed behaviors in the current UI:

- The creation flow is a three-step wizard with one textarea per step
- A `Quick Finish: Create Agent Now` shortcut is available on the creation screen
- A local history drawer is available from both the creation and chat screens
- Creating an agent redirects directly into a session-scoped chat URL
- The chat screen shows `Export`, `History`, and `New Agent` actions in the header
- Agent replies can include a collapsible `Show reasoning` section
- Conversation history is kept in localStorage for session restoration and history browsing

## What Users See

### 1. Create an agent

The home page presents a focused multi-step flow instead of a long form. The left side acts as progress navigation on desktop, while the right side contains the active step and textarea.

The three fields currently exposed are:

- `input_description`
- `output_description`
- `mission`

### 2. Land in chat immediately

After submission, the app redirects to `/chat?session=<id>`. The initial chat screen is minimal and session-specific, with the message composer fixed to the bottom.

### 3. Interact with the agent

Messages render in a simple two-party conversation format:

- user messages on the right
- agent messages on the left
- optional reasoning hidden behind a disclosure control

### 4. Revisit prior sessions

The history drawer shows locally stored sessions grouped by date and summarized by mission plus shortened input/output descriptions.

## State Snapshot

The current product state was manually verified against the running app on March 9, 2026. The visual walkthrough and screenshots live in [STATE.md](STATE.md).

## Backend Contract

The UX is backed by a two-step API:

1. `POST /api/v1/agent` creates a session and returns `session_id`
2. `POST /api/v1/chat` sends `agent_input` against that session

Sessions are in-memory only. If the backend restarts, existing chat URLs can expire and the frontend attempts to support agent recreation from locally saved spec data.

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
./smoke_test.sh
```

## Notes On Historical Docs

`.planning/` contains useful implementation history, but some entries describe earlier plans rather than the exact shipped UX. Treat the live app and source code as authoritative when documenting behavior.
