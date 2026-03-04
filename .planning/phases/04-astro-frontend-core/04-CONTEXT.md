# Phase 4: Astro Frontend Core — Context

**Gathered:** 2026-03-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the Astro + Preact frontend that wires users to the two-endpoint chat backend. Users fill a spec form to create an agent session, then chat with it in a message-bubble interface. Two Astro pages with Preact islands for interactivity.

**Roadmap deviation:** The original Phase 4 goal described "submit intention → see generated prompt → copy button." That flow is replaced by the two-screen chat architecture discussed here. REQUIREMENTS.md FE requirements (REQ-FE-001 through REQ-FE-006) were written for the old flow and should be reinterpreted by the planner in light of the chat UI decisions below.

**Backend available (Phase 3 complete):**
- `POST /api/v1/agent` — accepts `{input_description, output_description, mission}`, returns `{session_id}`
- `POST /api/v1/chat` — accepts `{session_id, agent_input}`, returns `{agent_output, reasoning, ...}` (full DSPy prediction via `toDict()`)
- `GET /health` — returns `{status: "ok", dspy_loaded: true}`
- All errors return JSON: `{error: "...", detail: "..."}`; 404 for unknown session, 422 for bad input, 502 for LM failure, 504 for timeout

</domain>

<decisions>
## Implementation Decisions

### UI flow
- **Two Astro pages:** `src/pages/index.astro` (spec form) and `src/pages/chat.astro` (chat interface)
- **Session ID in URL query param:** navigate to `/chat?session=<uuid>` after agent creation
- **Missing session on /chat:** redirect to `/` automatically (no error page, no state shown)
- **New Agent button on chat page:** navigates to `/` silently — old session abandoned in backend memory, no confirmation dialog

### Astro page structure
- Each page has a Preact island (via `client:load`) for the interactive portion
- Static Astro shell (head, basic layout) wraps each island
- No global layout component needed — two pages, each manages its own `<head>`
- Preact handles all state: form values, messages, loading, errors

### Spec form (`index.astro` / `SpecForm` island)
- **Three labeled textareas** with human-friendly labels and placeholder text:
  - *Input description* — placeholder: e.g. `A math question, like "What is 15% of 80?"`
  - *Output description* — placeholder: e.g. `A numeric answer with a brief explanation`
  - *Mission* — placeholder: e.g. `You are a patient math tutor. Show your working.`
- **All three fields required:** inline `"This field is required"` error shown under each blank field on submit attempt; Create Agent button does NOT disable until validation fires (validate on submit, not on change)
- **Create Agent button loading state:** button disables and shows spinner text (e.g. "Creating…") while `POST /agent` is in flight
- **On success:** `window.location.href = /chat?session=<id>` — standard navigation (not client-side router)
- **On error from POST /agent:** show toast/banner at top of form (same pattern as chat page errors)

### Chat page (`chat.astro` / `ChatApp` island)
- **Session ID read from URL:** `new URLSearchParams(window.location.search).get('session')` inside the Preact island
- **Message bubbles:**
  - User messages: right-aligned bubble
  - Agent messages: left-aligned bubble
  - All messages from the current page visit accumulate in Preact state (gone on refresh/navigate away)
- **Agent response fields shown:** `agent_output` as the primary bubble content; `reasoning` available via a collapsible toggle ("Show reasoning" / "Hide reasoning") beneath the agent bubble
- **Loading state:** message input textarea + send button both disabled; spinner appears in / replaces the send button while request is in flight
- **New Agent button:** visible in the page header/nav; navigates to `/` silently

### Error handling
- **Toast/banner pattern** (both pages): a dismissible error bar at the top of the content area
  - Background: amber/red; has a dismiss (×) button
  - Auto-dismisses after ~5s OR stays until dismissed — Claude's discretion
- **Chat-specific: stale session (404 from POST /chat):** toast message "Session expired — the server may have restarted" AND the New Agent button visually highlighted (e.g. pulsing border or accent color)
- **LM errors (502, 504):** toast with human-readable message ("The AI model is unavailable — try again" / "Request timed out — try again")
- **Network failure:** caught in fetch try/catch, shown as toast

### API client (`src/lib/api.ts`)
- **Full rewrite** of the Phase 1 placeholder — remove `GeneratePromptRequest` / `GeneratePromptResponse` / `generatePrompt`
- New exports:
  - `createAgent(spec: CreateAgentRequest): Promise<CreateAgentResponse>` — POST /agent
  - `sendMessage(req: ChatRequest): Promise<ChatResponse>` — POST /chat
- Types:
  ```ts
  interface CreateAgentRequest { input_description: string; output_description: string; mission: string; }
  interface CreateAgentResponse { session_id: string; }
  interface ChatRequest { session_id: string; agent_input: string; }
  interface ChatResponse { agent_output: string; reasoning?: string; [key: string]: unknown; }
  ```
- Error handling: throw typed errors with `status` and `message` fields so components can distinguish 404 vs 502 vs network failure
- `API_BASE_URL` from `import.meta.env.PUBLIC_API_URL ?? "http://localhost:8000"` (unchanged)

### Styling
- No component library, no CSS framework — plain CSS or Astro-scoped `<style>` blocks
- Claude's discretion on exact visual design; keep it minimal and functional
- Dark or light theme: Claude's discretion
- Chat bubbles: user right / agent left with distinct background colors

### Claude's Discretion
- Exact CSS / visual styling, color choices, font sizes
- Whether to use Astro `<style>` scoped blocks or a global `styles.css`
- Auto-dismiss timing for toasts
- Exact spinner implementation (CSS animation or unicode character)
- Whether `chat.astro` does the session redirect in Astro frontmatter (server-side) or Preact island (client-side) — either is acceptable
- Exact wording of placeholder text, labels, button text
- Whether "Show reasoning" toggle uses `<details>/<summary>` or Preact state

</decisions>

<code_context>
## Existing Code

### `frontend/src/lib/api.ts` — full rewrite needed
Current file exports `generatePrompt()` (old flow, wrong endpoint). Must be replaced entirely.

### `frontend/src/pages/index.astro` — replace content
Current file is a bare placeholder (`<h1>autoprompter</h1>`). Replace with spec form page.

### `frontend/src/pages/chat.astro` — create new
Does not exist yet. Create as new Astro page.

### `frontend/astro.config.mjs` — no changes needed
Preact integration and port 4321 already configured.

### `frontend/tsconfig.json` — no changes needed
`jsxImportSource: "preact"` already set; strict mode enabled.

### `frontend/src/env.d.ts` — no changes needed
Astro type declarations already present.

### No existing component files
`src/components/` does not exist yet. Preact island components should be created here (e.g. `SpecForm.tsx`, `ChatApp.tsx`).

### Backend API (Phase 3 — complete, do not modify)
- `backend/api/routes/agent.py` — POST /api/v1/agent
- `backend/api/routes/chat.py` — POST /api/v1/chat
- `backend/main.py` — CORS allows `http://localhost:4321`

</code_context>

<specifics>
## Specific Ideas

- The two-page design maps naturally to the two API calls: index.astro = POST /agent, chat.astro = POST /chat
- Passing session_id in the URL query param means the chat URL is bookmarkable (though the session expires on server restart)
- Keeping all message history in Preact state (not localStorage) aligns with the single-turn server design — no persistent history at this phase
- The collapsible reasoning toggle is valuable for a tool-builder who wants to see the LM's chain of thought

</specifics>

<deferred>
## Deferred Ideas

- **Generation history (localStorage)** — REQ-FE-007, Phase 5: persist previous intention→chat pairs across refreshes
- **Export as .txt** — REQ-FE-008, Phase 5: browser download of chat or agent output
- **Model selector** — REQ-FE-009 / REQ-BE-007, Phase 5: dropdown to select OpenRouter model per session
- **Multi-turn server-side history** — backend is single-turn; true multi-turn would require storing messages server-side
- **Markdown rendering in agent bubbles** — agent_output is plain text for now; rich rendering deferred
- **Mobile-responsive layout** — keep it functional at desktop width for v1; responsive polish deferred

</deferred>

---

*Phase: 04-astro-frontend-core*
*Context gathered: 2026-03-05*
