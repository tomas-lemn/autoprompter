# Phase 4: Astro Frontend Core - Research

**Researched:** 2026-03-05
**Domain:** Astro 5.x + Preact islands, TypeScript, browser fetch API, chat UI patterns
**Confidence:** HIGH

## Summary

Phase 4 builds a two-page Astro + Preact frontend on top of the completed Phase 3 FastAPI backend. The tech stack is fully installed and configured (Astro 5, @astrojs/preact, TypeScript strict + jsxImportSource preact). No new dependencies are required. The work is purely application code: rewrite api.ts, replace index.astro with a spec form, create chat.astro with a chat interface, and create two Preact island components (SpecForm.tsx, ChatApp.tsx).

The architecture is well-constrained by 04-CONTEXT.md. The only meaningful technical decision left to Claude is styling approach (scoped Astro style blocks vs. a global CSS file), toast auto-dismiss timing, spinner implementation, and whether `chat.astro` reads the session param in Astro frontmatter or in the Preact island. Since the project uses static output mode (no `output: "server"` in astro.config.mjs), `Astro.url.searchParams` is NOT available at build time — the session param MUST be read in the Preact island via `window.location.search`. This is consistent with what CONTEXT.md recommends.

**Primary recommendation:** Build two lean Preact islands (`SpecForm.tsx`, `ChatApp.tsx`) using hooks-only state management (no external state library), scoped `<style>` blocks in Astro pages for layout, inline `<style>` blocks in TSX components for component styles, and plain `fetch` with typed error objects in api.ts.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- Two Astro pages: `src/pages/index.astro` (spec form) and `src/pages/chat.astro` (chat interface)
- Session ID in URL query param: navigate to `/chat?session=<uuid>` after agent creation
- Missing session on /chat: redirect to `/` automatically (no error page, no state shown)
- New Agent button on chat page: navigates to `/` silently — old session abandoned in backend memory, no confirmation dialog
- Each page has a Preact island (via `client:load`) for the interactive portion
- Static Astro shell (head, basic layout) wraps each island
- No global layout component needed
- Preact handles all state: form values, messages, loading, errors
- Three labeled textareas (input_description, output_description, mission) with specific placeholder text
- All three fields required: inline "This field is required" error per field, validate on submit not on change
- Create Agent button disables and shows spinner text ("Creating…") while POST /agent is in flight
- On success: `window.location.href = /chat?session=<id>` (standard navigation, not client-side router)
- On error from POST /agent: show toast/banner at top of form
- Session ID read from URL: `new URLSearchParams(window.location.search).get('session')` inside Preact island
- User messages: right-aligned bubble; Agent messages: left-aligned bubble
- Chat history in Preact state only (not localStorage)
- agent_output as primary bubble content; reasoning available via collapsible toggle ("Show reasoning" / "Hide reasoning")
- Loading state: input textarea + send button both disabled; spinner in/replaces send button
- New Agent button visible in page header/nav; navigates to `/` silently
- Toast/banner pattern (both pages): dismissible error bar at top of content area, amber/red background, × dismiss button
- Chat 404: toast "Session expired — the server may have restarted" AND New Agent button visually highlighted
- 502: "The AI model is unavailable — try again"; 504: "Request timed out — try again"
- Network failure: caught in fetch try/catch, shown as toast
- api.ts full rewrite: remove generatePrompt(), add createAgent() and sendMessage()
- API_BASE_URL from `import.meta.env.PUBLIC_API_URL ?? "http://localhost:8000"` (unchanged)
- Error handling: throw typed errors with `status` and `message` fields
- No component library, no CSS framework — plain CSS or Astro-scoped `<style>` blocks
- No global layout component

### Claude's Discretion
- Exact CSS / visual styling, color choices, font sizes
- Whether to use Astro `<style>` scoped blocks or a global `styles.css`
- Auto-dismiss timing for toasts
- Exact spinner implementation (CSS animation or unicode character)
- Whether `chat.astro` does the session redirect in Astro frontmatter (server-side) or Preact island (client-side) — either is acceptable
- Exact wording of placeholder text, labels, button text
- Whether "Show reasoning" toggle uses `<details>/<summary>` or Preact state

### Deferred Ideas (OUT OF SCOPE)
- Generation history (localStorage) — Phase 5
- Export as .txt — Phase 5
- Model selector — Phase 5
- Multi-turn server-side history
- Markdown rendering in agent bubbles
- Mobile-responsive layout
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| REQ-FE-001 | Intention text input field (multiline) — reinterpreted as three-textarea spec form (input_description, output_description, mission) | Preact `useState` for textarea values; Astro page shell wraps SpecForm island |
| REQ-FE-002 | Generate button that submits intention to backend — reinterpreted as "Create Agent" button calling POST /api/v1/agent | `createAgent()` in api.ts; `window.location.href` navigation on success |
| REQ-FE-003 | Loading indicator shown during DSPy generation (1–30s) | Button disabled + spinner text during POST /agent; send button spinner during POST /chat |
| REQ-FE-004 | Generated prompt display (read-only, formatted) — reinterpreted as chat interface showing agent_output bubbles | ChatApp island; message state array in Preact; agent bubble shows agent_output |
| REQ-FE-005 | Copy to clipboard button — reinterpreted as collapsible reasoning toggle (Show/Hide reasoning) under agent bubble | `<details>/<summary>` HTML element (no JS state needed) or Preact useState toggle |
| REQ-FE-006 | Error display for failed generations — reinterpreted as toast/banner error pattern on both pages | Typed ApiError with status; component-level error state; toast rendered at page top |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| astro | ^5.0.0 | Static site generator + page routing | Already installed; handles page shell, head, routing |
| @astrojs/preact | ^4.0.0 | Preact island integration | Already installed; enables client:load hydration |
| preact | ^10.24.0 | UI component library | Already installed; 3kB React-compatible, hooks API identical |
| typescript | ^5.6.0 | Type checking | Already installed; strict mode + jsxImportSource preact configured |

### No Additional Installs Required
All dependencies are present in `frontend/package.json`. No new packages needed for Phase 4.

### Supporting (None Required)
The phase uses only built-in browser APIs (fetch, URLSearchParams, window.location) and existing packages. No additional state management library, CSS framework, or UI component library is needed or desired per CONTEXT.md.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Plain CSS in style blocks | Tailwind CSS | Tailwind requires install + config; locked out by no-CSS-framework decision |
| `<details>/<summary>` for reasoning toggle | Preact useState toggle | HTML native; zero JS; recommended for reasoning collapse |
| `window.location.search` for session param | Pass as Astro prop | Static pages can't read query params server-side; window.location is correct approach |
| Plain fetch in api.ts | axios / ky | Extra dependency; fetch is sufficient with typed errors |

**Installation:** No additional installs required.

## Architecture Patterns

### Recommended Project Structure
```
frontend/src/
├── components/          # Preact island components (CREATE new)
│   ├── SpecForm.tsx     # Island for index.astro — spec form logic
│   └── ChatApp.tsx      # Island for chat.astro — chat UI logic
├── lib/
│   └── api.ts           # REWRITE: createAgent() + sendMessage()
└── pages/
    ├── index.astro      # REPLACE: spec form page shell
    └── chat.astro       # CREATE: chat page shell
```

### Pattern 1: Astro Page Shell with Preact Island
**What:** Astro page provides static HTML shell (head, meta, minimal layout structure). All interactive logic lives in a single Preact island with `client:load`.
**When to use:** Every interactive page in this project.
**Example:**
```astro
---
// chat.astro — static frontmatter (no server-only APIs needed here)
---
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>autoprompter — chat</title>
  </head>
  <body>
    <ChatApp client:load />
  </body>
</html>

<style>
  body { margin: 0; font-family: system-ui, sans-serif; }
</style>
```

### Pattern 2: Session ID from URL in Preact Island
**What:** Since astro.config.mjs uses static output (no `output: "server"`), query params are NOT available in Astro frontmatter at build time. Read session from client-side URL inside the Preact island.
**When to use:** Any Preact island that needs URL query params.
**Example:**
```tsx
// Inside ChatApp.tsx (Preact island)
import { useState, useEffect } from 'preact/hooks';

export default function ChatApp() {
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const session = params.get('session');
    if (!session) {
      window.location.href = '/';
      return;
    }
    setSessionId(session);
  }, []);

  if (!sessionId) return null; // redirecting
  // ... rest of component
}
```

### Pattern 3: Typed API Error Handling
**What:** api.ts throws a typed `ApiError` class so components can distinguish 404 (session expired), 502 (LM failure), 504 (timeout), and network errors (no status).
**When to use:** In createAgent() and sendMessage() — both callers need error status discrimination.
**Example:**
```typescript
// src/lib/api.ts
export class ApiError extends Error {
  constructor(
    public readonly status: number | null, // null = network failure
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function apiFetch<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(null, 'Network error — check your connection');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const message = (data as { error?: string }).error ?? response.statusText;
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export async function createAgent(spec: CreateAgentRequest): Promise<CreateAgentResponse> {
  return apiFetch<CreateAgentResponse>(`${API_BASE_URL}/api/v1/agent`, spec);
}

export async function sendMessage(req: ChatRequest): Promise<ChatResponse> {
  return apiFetch<ChatResponse>(`${API_BASE_URL}/api/v1/chat`, req);
}
```

### Pattern 4: Preact Hooks State for Form + Loading
**What:** All form state, loading flags, and error state managed with `useState`. No external store needed.
**When to use:** SpecForm.tsx and ChatApp.tsx.
**Example:**
```tsx
// SpecForm.tsx — form state pattern
import { useState } from 'preact/hooks';
import { createAgent, ApiError } from '../lib/api';

interface FieldErrors {
  input_description?: string;
  output_description?: string;
  mission?: string;
}

export default function SpecForm() {
  const [fields, setFields] = useState({ input_description: '', output_description: '', mission: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);
  const [toastError, setToastError] = useState<string | null>(null);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const newErrors: FieldErrors = {};
    if (!fields.input_description.trim()) newErrors.input_description = 'This field is required';
    if (!fields.output_description.trim()) newErrors.output_description = 'This field is required';
    if (!fields.mission.trim()) newErrors.mission = 'This field is required';
    if (Object.keys(newErrors).length > 0) { setErrors(newErrors); return; }

    setLoading(true);
    try {
      const { session_id } = await createAgent(fields);
      window.location.href = `/chat?session=${session_id}`;
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Unexpected error';
      setToastError(message);
      setLoading(false);
    }
  };

  // render...
}
```

### Pattern 5: Chat Message Array in Preact State
**What:** Messages array held in component state. Each entry has `role: 'user' | 'agent'`, `content: string`, and optional `reasoning?: string`.
**When to use:** ChatApp.tsx.
**Example:**
```tsx
interface Message {
  role: 'user' | 'agent';
  content: string;
  reasoning?: string;
}

const [messages, setMessages] = useState<Message[]>([]);

const handleSend = async () => {
  const userMessage = input.trim();
  if (!userMessage || loading) return;
  setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
  setInput('');
  setLoading(true);
  try {
    const response = await sendMessage({ session_id: sessionId!, agent_input: userMessage });
    setMessages(prev => [...prev, {
      role: 'agent',
      content: response.agent_output,
      reasoning: response.reasoning,
    }]);
  } catch (err) {
    // handle error — set toast
  } finally {
    setLoading(false);
  }
};
```

### Pattern 6: Toast Error with Auto-Dismiss
**What:** Toast component holds error string in state; auto-dismisses after 5s via `useEffect` with cleanup.
**When to use:** Both SpecForm.tsx and ChatApp.tsx.
**Example:**
```tsx
// Inline toast component pattern
function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div class="toast">
      <span>{message}</span>
      <button onClick={onDismiss} aria-label="Dismiss">×</button>
    </div>
  );
}
```

### Pattern 7: Reasoning Collapsible via HTML details/summary
**What:** Native HTML `<details>/<summary>` requires zero JavaScript for the toggle. Simpler than Preact state.
**When to use:** Reasoning toggle beneath agent message bubble.
**Example:**
```tsx
{msg.reasoning && (
  <details class="reasoning-toggle">
    <summary>Show reasoning</summary>
    <p class="reasoning-text">{msg.reasoning}</p>
  </details>
)}
```

### Anti-Patterns to Avoid
- **Reading query params in Astro frontmatter on static pages:** `Astro.url.searchParams` does not contain query params on statically rendered pages — always use `window.location.search` inside the Preact island.
- **Importing from `preact` for hooks:** Always import hooks from `preact/hooks`, not from `preact` directly. JSX factory is in `preact/jsx-runtime` (handled by tsconfig jsxImportSource).
- **Using `class` vs `className`:** In Preact, use `class` (HTML attribute), not `className` (React-ism). Both work in Preact but `class` is idiomatic.
- **Passing functions as props to `client:load` islands:** Astro requires all props to islands to be serializable. Do not pass callbacks from Astro pages down to Preact islands — all logic must live inside the island.
- **Calling fetch synchronously or without try/catch:** Network failures throw; always wrap in try/catch.
- **Mutating messages array directly:** Always use `setMessages(prev => [...prev, newMsg])` — never push to the array.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HTML collapsible section | Custom expand/collapse with useState | `<details>/<summary>` | Native HTML; no JS needed; accessibility built-in |
| URL query param reading | Custom URL parser | `new URLSearchParams(window.location.search)` | Standard browser API; handles encoding correctly |
| Form submission | Custom event system | Standard `onSubmit` handler on `<form>` | Works with browser defaults; prevent default, validate, submit |
| Auto-scroll to latest message | Custom scroll logic | `useRef` on message container + `scrollIntoView()` | Simple; reliable cross-browser |

**Key insight:** This phase involves no complex algorithms. Every "hard" problem (URL parsing, collapse toggle, auto-scroll) has a native browser or HTML solution that is simpler than any custom implementation.

## Common Pitfalls

### Pitfall 1: Static Output Mode — No Server-Side Query Params
**What goes wrong:** Developer uses `Astro.url.searchParams.get('session')` in chat.astro frontmatter, gets `null` in production even though the URL has the param.
**Why it happens:** astro.config.mjs has no `output: "server"` — pages are statically rendered at build time, so query strings are unknown.
**How to avoid:** Read session param ONLY inside the Preact island with `window.location.search`. This is already specified in CONTEXT.md.
**Warning signs:** Session always null, immediate redirect to `/` on every chat load.

### Pitfall 2: Import Source Confusion — `preact` vs `preact/hooks`
**What goes wrong:** Hooks (`useState`, `useEffect`, `useRef`) imported from `"preact"` instead of `"preact/hooks"` — causes runtime errors or undefined exports.
**Why it happens:** React pattern is `import { useState } from 'react'`; Preact separates hooks into a sub-package.
**How to avoid:** Always `import { useState, useEffect, useRef } from 'preact/hooks'`.
**Warning signs:** `useState is not a function` or `Cannot read properties of undefined`.

### Pitfall 3: TypeScript JSX — `class` vs `className`
**What goes wrong:** Preact accepts both `class` and `className`, but TypeScript may warn about `class` in TSX because it sees React types. With `jsxImportSource: "preact"` in tsconfig.json, Preact's JSX types are used — `class` is correct and TypeScript should accept it.
**Why it happens:** Muscle memory from React projects.
**How to avoid:** Use `class` in Preact TSX. If TypeScript complains, check that `jsxImportSource: "preact"` is set — it already is in this project.

### Pitfall 4: Toast Re-Trigger on Same Error
**What goes wrong:** Setting the same error message twice doesn't re-trigger the 5s auto-dismiss `useEffect` because the dependency `[message]` doesn't change.
**Why it happens:** useEffect only re-runs when dependencies change.
**How to avoid:** Include an `id` (e.g. `Date.now()`) in toast state so the same message text can re-trigger: `setToastError({ id: Date.now(), text: message })`.

### Pitfall 5: Lost Scroll Position in Chat
**What goes wrong:** New messages appear but the user must manually scroll down to see them.
**Why it happens:** DOM doesn't auto-scroll on state update.
**How to avoid:** After appending a new message, call `scrollIntoView()` on a ref attached to the bottom of the message list or the last message.

### Pitfall 6: Session ID Null During First Render
**What goes wrong:** ChatApp reads sessionId from URL in useEffect (runs after first render), causing a render with `sessionId === null` before the effect runs. If the component renders chat UI immediately, it may attempt to send messages before sessionId is set.
**Why it happens:** useEffect is asynchronous relative to render.
**How to avoid:** Guard: render `null` (or a loading placeholder) while `sessionId === null`. The redirect-or-set pattern in Pattern 2 above handles this correctly.

## Code Examples

Verified patterns from official sources:

### Preact Island in Astro Page
```astro
---
import SpecForm from '../components/SpecForm.tsx';
---
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>autoprompter</title>
  </head>
  <body>
    <main>
      <SpecForm client:load />
    </main>
  </body>
</html>
```
Source: [Astro framework components docs](https://docs.astro.build/en/guides/framework-components/)

### Preact Hooks Imports (Correct)
```typescript
// Source: https://preactjs.com/guide/v10/hooks/
import { useState, useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
```

### TypeScript Interface for Message State
```typescript
// No external source needed — standard TypeScript discriminated union pattern
interface Message {
  id: number;        // Date.now() — for React key and scroll targeting
  role: 'user' | 'agent';
  content: string;
  reasoning?: string;
}
```

### api.ts Complete Type Definitions
```typescript
// Source: 04-CONTEXT.md (locked decision)
const API_BASE_URL = import.meta.env.PUBLIC_API_URL ?? "http://localhost:8000";

export interface CreateAgentRequest {
  input_description: string;
  output_description: string;
  mission: string;
}
export interface CreateAgentResponse { session_id: string; }
export interface ChatRequest { session_id: string; agent_input: string; }
export interface ChatResponse { agent_output: string; reasoning?: string; [key: string]: unknown; }

export class ApiError extends Error {
  constructor(public readonly status: number | null, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}
```

### Session Redirect Guard (Preact island)
```typescript
// Source: CONTEXT.md + browser URLSearchParams API
useEffect(() => {
  const session = new URLSearchParams(window.location.search).get('session');
  if (!session) {
    window.location.href = '/';
  } else {
    setSessionId(session);
  }
}, []);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| External state library (Redux, Zustand) | Preact hooks (useState) for simple local state | ~2020+ | No extra dependency for single-component state |
| `className` in Preact | `class` attribute (idiomatic Preact) | Always | Cleaner JSX, correct with jsxImportSource preact |
| Global CSS file | Astro scoped `<style>` blocks | Astro 1.0+ | Styles co-located with components, no leakage |
| React JSX transform | Preact JSX via `jsxImportSource: "preact"` | Astro @preact 4.0+ | No manual h() import; standard JSX syntax |

**Deprecated/outdated:**
- `import { h } from 'preact'`: Not needed with `jsxImportSource: "preact"` in tsconfig — already configured in this project.
- `class Config` in Pydantic: Not frontend-relevant, noted for completeness from STATE.md.

## Open Questions

1. **New Agent button highlight on 404 — exact visual implementation**
   - What we know: CONTEXT.md says "visually highlighted (e.g. pulsing border or accent color)" — left to Claude's discretion
   - What's unclear: Whether a CSS animation class added via `useState` or a permanent highlight during 404 error state
   - Recommendation: Add a `sessionExpired` boolean to ChatApp state; when true, add a CSS class to the New Agent button that applies a pulsing border animation via `@keyframes`. Remove the class when user navigates away (irrelevant since navigation leaves the page).

2. **Auto-scroll target — ref on container or last message**
   - What we know: Standard pattern is either `useRef` on a sentinel `<div>` at the bottom of the list, or `scrollIntoView()` on the last message element
   - What's unclear: Not explicitly specified in CONTEXT.md
   - Recommendation: Use a sentinel `<div ref={bottomRef} />` after the messages list; call `bottomRef.current?.scrollIntoView({ behavior: 'smooth' })` after each state update that adds a message.

## Validation Architecture

> `workflow.nyquist_validation` is not set in .planning/config.json — treating as enabled.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None detected — no vitest/playwright config in frontend/ |
| Config file | None — Wave 0 gap |
| Quick run command | `pnpm --filter frontend check` (astro type-check) |
| Full suite command | `pnpm --filter frontend check` (until test framework added) |

**Note:** The frontend has no test framework configured. `astro check` performs TypeScript type-checking but is not a unit/integration test runner. Given the coarse granularity setting and that this is a UI-heavy phase with Preact islands (hard to unit-test without a DOM environment), the practical validation strategy is:

1. TypeScript type-checking (`pnpm check` / `astro check`) — catches type errors in api.ts and component props
2. Manual browser smoke test — load index.astro, fill form, create agent, verify redirect to /chat?session=..., send a message, verify bubble
3. No automated component tests in Phase 4 (vitest + @preact/testing-library would be Phase 5 if desired)

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-FE-001 | Three textarea spec form renders | manual-only | `pnpm --filter frontend check` (type check only) | ❌ Wave 0 |
| REQ-FE-002 | Create Agent button calls POST /agent, navigates | manual-only | `pnpm --filter frontend check` | ❌ Wave 0 |
| REQ-FE-003 | Spinner/loading state shown during requests | manual-only | `pnpm --filter frontend check` | ❌ Wave 0 |
| REQ-FE-004 | Chat bubbles display agent_output | manual-only | `pnpm --filter frontend check` | ❌ Wave 0 |
| REQ-FE-005 | Reasoning toggle show/hide | manual-only | `pnpm --filter frontend check` | ❌ Wave 0 |
| REQ-FE-006 | Toast error shown on API failures | manual-only | `pnpm --filter frontend check` | ❌ Wave 0 |

**Justification for manual-only:** Preact islands require a DOM environment (jsdom or browser) and hydration simulation. Setting up vitest + @preact/testing-library adds ~30 min of scaffolding work. Given coarse granularity and that the backend has full test coverage, manual browser verification is the appropriate gate for this phase.

### Sampling Rate
- **Per task commit:** `pnpm --filter frontend check` (type-check, ~5s)
- **Per wave merge:** `pnpm --filter frontend check` + manual browser smoke test
- **Phase gate:** TypeScript clean + browser smoke test passing before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `frontend/src/components/` directory — does not exist; must be created with SpecForm.tsx and ChatApp.tsx
- [ ] `frontend/src/components/SpecForm.tsx` — covers REQ-FE-001, REQ-FE-002, REQ-FE-003, REQ-FE-006
- [ ] `frontend/src/components/ChatApp.tsx` — covers REQ-FE-004, REQ-FE-005, REQ-FE-003, REQ-FE-006
- [ ] `frontend/src/pages/chat.astro` — does not exist; must be created

## Sources

### Primary (HIGH confidence)
- [Astro framework components docs](https://docs.astro.build/en/guides/framework-components/) — client directives, prop serialization constraints
- [Astro @astrojs/preact integration docs](https://docs.astro.build/en/guides/integrations-guide/preact/) — jsxImportSource setup, configuration options
- [Astro API reference](https://docs.astro.build/en/reference/api-reference/) — Astro.url behavior on static vs. server pages
- [Preact hooks guide v10](https://preactjs.com/guide/v10/hooks/) — useState, useEffect, useRef patterns
- `frontend/astro.config.mjs` (project file) — confirmed static output mode, port 4321
- `frontend/tsconfig.json` (project file) — confirmed jsxImportSource: "preact", strict mode
- `frontend/package.json` (project file) — confirmed installed versions

### Secondary (MEDIUM confidence)
- [Preact TypeScript guide v10](https://preactjs.com/guide/v10/typescript/) — TypeScript usage patterns (verified with official docs)

### Tertiary (LOW confidence)
- WebSearch community patterns for chat bubble CSS — not verified against official source; implementation is straightforward CSS

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified in package.json, all config files inspected
- Architecture: HIGH — locked decisions from CONTEXT.md, patterns verified against official Astro and Preact docs
- Pitfalls: HIGH — static output mode pitfall verified by inspecting astro.config.mjs; hook import pattern from official Preact docs
- Validation: MEDIUM — no test framework configured; `astro check` coverage confirmed via package.json scripts

**Research date:** 2026-03-05
**Valid until:** 2026-06-05 (stable — Astro 5.x and Preact 10 are stable, no breaking changes expected in 90 days)
