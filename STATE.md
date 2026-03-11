# App State

Verified against the running app on March 11, 2026 at `http://localhost:4321`.

This file documents the current product state from a user perspective. It reflects the live home dashboard, the dedicated create-agent route, and the persisted chat experience backed fully by PostgreSQL.

## Summary

The app now starts on a shared home dashboard instead of the builder.

The current product supports:

1. Shared persisted agents
2. Multiple sessions per agent
3. A dedicated create flow at `/agents/new`
4. A persisted chat route at `/chat?session=<id>`
5. Session naming after the first successful user message
6. Agent-level optimization reused across later sessions

## Home Dashboard

The `/` route is now a workspace dashboard.

Observed directly in the running app:

- A welcome panel introduces the product and links to `Create New Agent`
- `Existing agents` renders cards for every persisted agent
- Each card shows:
  - agent name
  - mission preview
  - input and output schema summaries
  - session count
  - last activity
  - `New Chat`
- `Recent sessions` lists the most recent persisted sessions separately from the agent cards
- Recent sessions show:
  - session title
  - agent name
  - message count
  - last activity
  - deep link into `/chat?session=<id>`
- Metrics, search, settings, and profile controls are intentionally absent in this version

![Home dashboard](docs/state-images/12-home-dashboard.png)

## Create-Agent Flow

Agent creation moved from `/` to `/agents/new`.

The builder remains a four-step wizard:

1. `Input description`
2. `Output description`
3. `Mission`
4. `Decision`

The route still supports both launch branches:

- `Chat Now`
- `Optimize Agent`

Current UX notes:

- The left rail now includes a `Back to Home` action instead of local history
- The wizard no longer restores specs from browser local storage
- Finishing the flow creates the agent and immediately opens its first session
- Agent naming now happens during creation, so the chat header already knows the agent label before the first message

![Create agent route](docs/state-images/14-create-agent-route.png)

### Step 2: Output Description

After the input schema is completed, the second step defines the exact response shape the agent should return later in chat and, if chosen, during optimization.

Observed in the verified run:

- The screen title changes to `Shape the final result`
- The same schema editor pattern is reused for output fields
- Each output field still includes `name`, `type`, and `description`
- The example configuration used:
  - `industry` as `string`

![Create output step](docs/state-images/15-create-output-step.png)

### Step 3: Mission

The third step is the mission editor.

Observed directly in the running app:

- The screen title changes to `Set the core objective`
- The mission is still entered in a large single textarea
- The route keeps the keyboard hint for advancing with `Enter`
- The verified mission used:
  - `Classify a company name into a likely industry and answer with a concise structured output.`

![Create mission step](docs/state-images/16-create-mission-step.png)

### Step 4: Decision

The fourth step still branches the flow into direct chat or optimization.

Observed in the verified UI:

- `Chat Now` remains the direct path into the first persisted session
- `Optimize Agent` is still visually recommended
- The step copy now sits inside the dedicated `/agents/new` route instead of the old home page

![Create decision step](docs/state-images/17-create-decision-step.png)

### Optimization Dataset

Choosing `Optimize Agent` expands the dataset builder in the same route.

Observed in the verified dataset state:

- The builder creates paired example forms from the saved schemas
- Each example contains:
  - structured input fields generated from the input schema
  - structured expected-output fields generated from the output schema
- The route still recommends at least 3 examples while allowing 1 complete example
- The verified example used:
  - `company_name = Stripe`
  - `industry = Fintech`

![Optimization dataset](docs/state-images/18-optimization-dataset.png)

### Optimization Progress

Running the optimizer still replaces the wizard with the full-screen progress state before redirecting into chat.

Observed in the live app:

- The progress view keeps the staged optimizer copy
- The page remains route-local to `/agents/new` while optimization is running
- After completion, the app redirects to the first chat session for the optimized agent

![Optimization progress](docs/state-images/19-optimization-progress.png)

## Chat Experience

The chat page is now hydrated from `GET /api/v1/sessions/{session_id}` rather than browser session history.

Observed in the verified session:

- The header shows:
  - agent name
  - session name
  - mission summary
  - optimization badge when applicable
  - `New Chat`
  - `Home`
- Before the first message, the session title is `Untitled session`
- After the first successful message:
  - the assistant response is persisted,
  - assistant reasoning is available in the UI and stored,
  - a short session name is generated and shown in the header
- The structured input form is still generated from the saved input schema
- `New Chat` creates another empty session for the same agent and redirects immediately

In the verified run:

- Agent name: `Industry Classifier`
- First user input: `Stripe`
- Generated session name: `Stripe Industry Classification`
- Structured response: `industry = Fintech`

![Named chat session](docs/state-images/13-chat-named-session.png)

## Home + Session Relationship

The verified flow confirmed the new agent/session split:

1. Create agent on `/agents/new`
2. Land in the first session
3. Send the first message and receive a generated session title
4. Click `New Chat` in the chat header
5. Land in a second empty session for the same agent
6. Return home and see:
   - the agent card session count incremented
   - the named first session in `Recent sessions`
   - the new empty session listed separately as `Untitled session`

## Persistence Notes

The current implementation persists:

- agent definitions in `agents`
- session metadata in `agent_sessions`
- conversation turns in `session_messages`

This means:

- chat history survives page reloads and backend restarts
- multiple sessions can reuse the same agent definition
- agent-level optimization is reusable by future sessions
- browser local storage is no longer the source of truth for session history
