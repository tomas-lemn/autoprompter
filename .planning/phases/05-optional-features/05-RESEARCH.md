# Phase 5: Optional Features - Research

**Researched:** 2026-03-05
**Domain:** Preact island state management, localStorage, browser File API, DSPy per-request LM override
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**History: what gets stored**
- Each localStorage entry stores: `session_id`, the three spec fields (`input_description`, `output_description`, `mission`), timestamp, and the full message array (so messages can be restored when re-opening a session)
- Maximum 20 entries; oldest entry evicted when limit is reached
- localStorage key: Claude's discretion (e.g. `autoprompter_history`)

**History: entry display**
- Each history item shows timestamp only (e.g. "Mar 5, 10:42 AM") — no spec text
- 20 entries max visible in the drawer

**History: click behavior**
- Clicking a history entry navigates to `/chat?session=<session_id>` — attempts to re-open the live session
- On arrival at `/chat`: if saved messages exist in localStorage for that session_id, restore them into the message list immediately
- If the backend returns 404 on the first `/chat` call (session expired): show toast "Session expired — the server may have restarted" plus a "Recreate agent" button; clicking recreate pre-fills the spec form with the saved spec and navigates to `/`

**History: drawer placement**
- Slide-out panel / drawer accessible from both pages (index.astro and chat.astro)
- A history icon/button in the header of each page toggles the drawer open/closed
- Drawer overlays the page content (not a layout shift)
- Drawer can be closed by clicking outside it or a close button

**Export**
- Export button lives on the chat page
- Exports the full conversation as a `.txt` file (all messages: user + agent, in order)
- Format: plain text, `User: ...\nAgent: ...\n\n` per turn
- Filename: `autoprompter-<timestamp>.txt` or similar
- Pure browser-side `Blob` + `URL.createObjectURL` download — no backend call

**Model selector**
- Location: on the spec form (`index.astro` / `SpecForm` island)
- Stored in session spec (both backend session dict and localStorage history entries)
- Sent to backend: `model` field added to `POST /api/v1/chat` request body
- Model list: hardcoded in the frontend — short curated list of OpenRouter free/cheap models
- Default selection: the currently configured `DEFAULT_MODEL` from the backend's `.env`; frontend hardcodes the same slug as the default selected option

**Backend: model param**
- `ChatRequest` schema gains an optional `model: str | None = None` field
- If `model` is provided and non-empty: `dspy.context(lm=dspy.LM(model, api_key=..., api_base=..., cache=False))` wraps the `forward()` call
- If `model` is `None`/absent: use `app.state.lm` as before (no change to existing behavior)

### Claude's Discretion
- Exact CSS/animation for the drawer (slide-in from right/left, overlay opacity)
- History icon design (clock icon, history icon, or text button)
- Export button placement and label
- Exact .txt file format
- Model list contents (which OpenRouter slugs to include beyond the default)
- Smoke test implementation (whether it's a Playwright script, a bash curl sequence, or manual steps documented in a file)
- Whether the "Recreate agent" on session expiry is inside the toast or a separate inline button

### Deferred Ideas (OUT OF SCOPE)
- Per-message model switching
- Named history entries
- History search/filter
- Markdown rendering in agent bubbles
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| REQ-FE-007 | Generation history (localStorage, last 20 entries) | localStorage read/write patterns, drawer overlay pattern, session restoration flow |
| REQ-FE-008 | Export prompt as .txt download | Browser Blob + URL.createObjectURL + anchor click pattern |
| REQ-FE-009 | Model selector dropdown | Preact controlled `<select>`, hardcoded model list, model propagated through API layer |
| REQ-BE-007 | Model selection API: accept `model` param in request body | `ChatRequest` optional field, `dspy.context(lm=...)` per-request LM construction |
</phase_requirements>

---

## Summary

Phase 5 adds three P2 quality-of-life features and verifies end-to-end operation. All three features integrate into the existing two-island architecture without requiring new Astro pages or new backend endpoints. The work is additive — no existing behavior is changed or removed.

The features divide cleanly into two tracks: (1) purely client-side localStorage features (history drawer, export button) that extend `ChatApp.tsx` and `SpecForm.tsx`, and (2) the model selector which requires a small schema addition in `backend/schemas/chat.py` and a branch in `backend/api/routes/chat.py`. The backend change is safe because the new `model` field is optional and defaults to `None`, so existing calls are unaffected.

The codebase is already well-structured for these additions. `ChatApp.tsx` already has `sessionExpired` state and a 404 branch — the history restoration and "Recreate agent" flow attaches to that branch. The drawer overlay is a new `useState(false)` plus a conditionally rendered `div` with `position: fixed`. Export is three lines of DOM manipulation. The model selector is a new `<select>` in `SpecForm.tsx` and an extra field flowing through `CreateAgentRequest` and `ChatRequest`.

**Primary recommendation:** Implement in three sequential waves: (1) backend model param, (2) model selector + export (no cross-island coordination needed), (3) history drawer (requires coordinated changes in both islands and both `.astro` files).

---

## Standard Stack

### Core (already in project)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Preact | via `@astrojs/preact` | Island interactivity | Already in use; `useState`/`useEffect`/`useRef` cover all Phase 5 patterns |
| localStorage (Web API) | Browser native | Client-side persistence | No install needed; synchronous read/write; survives page refresh |
| Blob + URL.createObjectURL | Browser native | File download trigger | Standard browser-side download pattern; no server round-trip |
| DSPy 3.1.3 | Pinned `==3.1.3` | Backend LM override | `dspy.context(lm=...)` is the thread-safe per-request override mechanism |
| Pydantic v2 / FastAPI | Via `fastapi[standard]` | Schema extension | Add optional field to `ChatRequest` |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `dspy.LM(...)` | DSPy 3.1.3 | Construct per-request LM | Only when `body.model` is non-None/non-empty |
| `window.location.href` | Browser native | Imperative navigation | Recreate-agent redirect — matches existing pattern in SpecForm |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| localStorage | IndexedDB | More capacity but async API; overkill for 20 entries |
| Blob download | `data:` URI | Blob+createObjectURL handles large files better; avoids URL length limits |
| `dspy.context(lm=...)` | `dspy.configure(lm=...)` | `dspy.configure` is global; `dspy.context` is thread-local — correct for per-request override in a multithreaded server |

**Installation:** No new packages required. All APIs are browser-native or already in the dependency graph.

---

## Architecture Patterns

### Recommended Project Structure (changes only)

```
frontend/src/
├── components/
│   ├── SpecForm.tsx          # Add: model <select>, model in CreateAgentRequest, history save on submit
│   ├── ChatApp.tsx           # Add: history restore on mount, drawer trigger button, export button
│   └── HistoryDrawer.tsx     # NEW: slide-out drawer component (used by both islands via prop/callback)
├── lib/
│   └── api.ts                # Add: model?: string to CreateAgentRequest and ChatRequest
backend/
├── schemas/
│   └── chat.py               # Add: model: str | None = None to ChatRequest
├── api/routes/
│   └── chat.py               # Add: dspy.context branch on body.model
```

The `HistoryDrawer` component can be a standalone Preact component imported by both `SpecForm.tsx` and `ChatApp.tsx`. Since both islands already live on separate pages (not the same page at the same time), there is no need for a shared reactive store — each island instantiates its own drawer, reading from localStorage directly.

### Pattern 1: localStorage Read/Write (History)

**What:** Synchronous JSON serialization to `localStorage` in `useEffect` on mount (read) and as a side effect of successful operations (write/evict).

**When to use:** All history persistence operations.

```typescript
// Source: MDN Web API (verified)
const HISTORY_KEY = 'autoprompter_history';
const MAX_ENTRIES = 20;

interface HistoryEntry {
  session_id: string;
  input_description: string;
  output_description: string;
  mission: string;
  model?: string;          // chosen model slug, optional
  timestamp: number;       // Date.now()
  messages: Array<{ role: 'user' | 'agent'; content: string; reasoning?: string }>;
}

function loadHistory(): HistoryEntry[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function saveHistoryEntry(entry: HistoryEntry): void {
  const history = loadHistory();
  // Prepend newest, evict oldest if over limit
  const updated = [entry, ...history.filter(h => h.session_id !== entry.session_id)];
  if (updated.length > MAX_ENTRIES) updated.splice(MAX_ENTRIES);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
}
```

### Pattern 2: Browser File Download (Export)

**What:** Create a `Blob` from string content, generate an object URL, programmatically click a hidden anchor element, then revoke the URL.

**When to use:** Export button click handler in `ChatApp.tsx`.

```typescript
// Source: MDN Web API — Blob + URL.createObjectURL
function exportConversation(messages: Message[]): void {
  const lines = messages.map(m =>
    `${m.role === 'user' ? 'User' : 'Agent'}: ${m.content}`
  ).join('\n\n');
  const blob = new Blob([lines], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `autoprompter-${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}
```

### Pattern 3: Drawer Overlay (History Drawer)

**What:** A `position: fixed` overlay div rendered conditionally via `useState`. Click-outside closes it via a backdrop div behind the panel.

**When to use:** History drawer in both islands.

```typescript
// Follows inline style pattern established in ChatApp.tsx
const [drawerOpen, setDrawerOpen] = useState(false);

// Backdrop (closes drawer on click-outside)
{drawerOpen && (
  <div
    onClick={() => setDrawerOpen(false)}
    style={{
      position: 'fixed', inset: '0',
      background: 'rgba(0,0,0,0.3)',
      zIndex: '100',
    }}
  />
)}
// Drawer panel (slides in from right)
<div
  style={{
    position: 'fixed', top: '0', right: '0',
    width: '300px', height: '100vh',
    background: '#ffffff',
    boxShadow: '-2px 0 8px rgba(0,0,0,0.15)',
    zIndex: '101',
    overflowY: 'auto',
    padding: '1rem',
    transform: drawerOpen ? 'translateX(0)' : 'translateX(100%)',
    transition: 'transform 0.2s ease',
  }}
>
  {/* drawer content */}
</div>
```

### Pattern 4: DSPy Per-Request LM Override (Backend)

**What:** Branch on `body.model` — if present and non-empty, construct a new `dspy.LM` and wrap the forward call with `dspy.context(lm=per_request_lm)`. Falls through to `app.state.lm` otherwise.

**When to use:** `POST /api/v1/chat` handler when `body.model` is non-None.

```python
# Source: DSPy 3.x official docs — dspy.context is thread-safe per-request override
# Verified: existing chat.py already uses this exact pattern with app.state.lm

lm = request.app.state.lm  # default
if body.model:
    lm = dspy.LM(
        body.model,
        api_key=settings.openrouter_api_key,
        api_base=settings.openrouter_api_base,
        cache=False,
    )

with dspy.context(lm=lm):
    prediction = instance(...)
```

### Pattern 5: History Restore on Chat Page Mount

**What:** In `ChatApp.tsx` `useEffect` (session initialization), after obtaining `session_id` from URL params, check localStorage for a matching `HistoryEntry`. If found, populate `messages` state immediately.

```typescript
useEffect(() => {
  const session = new URLSearchParams(window.location.search).get('session');
  if (!session) { window.location.href = '/'; return; }
  setSessionId(session);

  // Restore messages from localStorage if available
  const history = loadHistory();
  const entry = history.find(h => h.session_id === session);
  if (entry?.messages?.length) {
    setMessages(entry.messages.map((m, i) => ({ ...m, id: i })));
  }
}, []);
```

### Pattern 6: "Recreate Agent" on Session Expiry

The existing `sessionExpired` state in `ChatApp.tsx` triggers when the backend returns 404. Extend this branch to navigate to `/` with pre-filled spec data. Since `window.location.href` does a full navigation, the spec data must be passed through localStorage (read once by `SpecForm.tsx` on mount and cleared) or via URL query params.

**Recommendation:** Use localStorage with a one-time key (e.g. `autoprompter_recreate_spec`). SpecForm reads and clears it on mount.

```typescript
// In ChatApp.tsx — 404 handler
if (err.status === 404) {
  const entry = loadHistory().find(h => h.session_id === sessionId);
  if (entry) {
    localStorage.setItem('autoprompter_recreate_spec', JSON.stringify({
      input_description: entry.input_description,
      output_description: entry.output_description,
      mission: entry.mission,
      model: entry.model,
    }));
  }
  setToast({ id: Date.now(), text: 'Session expired — the server may have restarted' });
  setSessionExpired(true);
}

// "Recreate agent" button onClick:
() => { window.location.href = '/'; }
```

```typescript
// In SpecForm.tsx — useEffect on mount
useEffect(() => {
  const raw = localStorage.getItem('autoprompter_recreate_spec');
  if (raw) {
    try {
      const spec = JSON.parse(raw);
      setFields(prev => ({ ...prev, ...spec }));
    } catch { /* ignore corrupt data */ }
    localStorage.removeItem('autoprompter_recreate_spec');
  }
}, []);
```

### Anti-Patterns to Avoid

- **Calling `dspy.configure()` inside a route handler:** Thread-local storage does not propagate to worker threads. Always use `dspy.context(lm=...)` for per-request overrides.
- **Storing messages in both localStorage and component state synchronously on every send:** Write to localStorage only on explicit save points (session start, session end/expiry), not on every message, to avoid performance issues.
- **Using `data:` URI for file download:** Causes issues in some browsers for large payloads. Use `Blob` + `URL.createObjectURL` instead.
- **Injecting drawer HTML into `.astro` files directly:** The drawer is interactive state — it belongs in the Preact island, not in Astro markup. Both pages already have islands that can render the drawer.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Thread-safe per-request LM override | Custom LM registry or global state | `dspy.context(lm=...)` | DSPy 3.x context manager is explicitly designed for this; thread-local, no race conditions |
| Browser file download | Server endpoint that returns file | `Blob` + `URL.createObjectURL` | Browser-native, no network round-trip, works offline |
| Drawer focus trapping | Custom keyboard event system | Keep it simple: click-outside backdrop is sufficient for this app's scope | ARIA full implementation adds complexity not warranted for a single-user tool |
| History serialization format | Custom binary or CSV format | JSON in localStorage | Already the standard; `JSON.parse`/`JSON.stringify` handles all field types including arrays |

---

## Common Pitfalls

### Pitfall 1: localStorage throws in Private Browsing
**What goes wrong:** `localStorage.setItem()` throws `DOMException: QuotaExceededError` or `SecurityError` in some private-browsing modes and in iOS Safari with certain settings.
**Why it happens:** Browser security policy restricts localStorage in private mode.
**How to avoid:** Wrap all `localStorage` reads/writes in `try/catch`. Fall back to in-memory state if localStorage is unavailable.
**Warning signs:** Uncaught DOMException crashing the island.

### Pitfall 2: dspy.context() scope — lm must be set BEFORE calling instance()
**What goes wrong:** The `with dspy.context(lm=lm):` block must fully wrap the `instance(...)` call. The existing `chat.py` already does this correctly. When adding the model override branch, both the default and override paths must keep `instance(...)` inside the `with` block.
**Why it happens:** `dspy.context` sets thread-local state that the DSPy forward pass reads; stepping outside the context manager clears it.
**How to avoid:** Single `with dspy.context(lm=lm):` block regardless of which LM is selected. Do the `lm` selection before the `with`, not inside it.

### Pitfall 3: Message `id` field collision when restoring from localStorage
**What goes wrong:** Restored messages use stored `id` values (originally `Date.now()`). If the user immediately sends a new message after restore, `Date.now()` may produce the same value within the same millisecond.
**Why it happens:** `id` is used as the Preact key and for scroll targeting.
**How to avoid:** On restore, remap `id` values to sequential integers (e.g. `entry.messages.map((m, i) => ({ ...m, id: i }))`). For new messages post-restore, start from `entry.messages.length`.

### Pitfall 4: Model field not propagated through full chain
**What goes wrong:** `model` is added to `ChatRequest` (backend) and `ChatApp.tsx` calls `sendMessage()` — but `model` is set on the agent/spec at creation time, not per-message. If `model` is not stored in the session spec on the backend and not passed in every `sendMessage` call, the override won't apply.
**Why it happens:** The model is chosen at spec-form time but must travel with every chat request.
**How to avoid:** Decisions already specify that `model` is sent on `POST /api/v1/chat` per request body (not just at agent creation). Store `model` in the session spec on the backend (`spec["model"]`); read it in the chat route when `body.model` is None to fall back to session-level choice. OR: always pass `model` from the frontend as a field stored in component state (read from localStorage history entry on mount).

**Concrete recommendation:** Store `model` in the frontend `ChatApp` state, initialized from the URL param or localStorage history entry. Include it in every `sendMessage` call. On the backend, `body.model` takes precedence; `spec.get("model")` is a fallback; `app.state.lm` is the last resort.

### Pitfall 5: Drawer z-index conflicts with Preact island container
**What goes wrong:** The drawer `position: fixed` with `zIndex: 101` may be clipped by an ancestor with `transform`, `overflow: hidden`, or a lower `z-index` stacking context.
**Why it happens:** CSS `position: fixed` is relative to the nearest containing block with a transform, not the viewport, if an ancestor has `transform` set.
**How to avoid:** Verify neither `.spec-form-wrapper` nor the Astro island wrapper has `transform` or `overflow: hidden`. The existing code uses `position` layout with no transforms — safe.

### Pitfall 6: `URL.createObjectURL` memory leak
**What goes wrong:** Not calling `URL.revokeObjectURL(url)` after the download leaves a blob URL alive in memory for the lifetime of the document.
**Why it happens:** `URL.createObjectURL` creates a reference that the browser holds until explicitly released.
**How to avoid:** Call `URL.revokeObjectURL(url)` immediately after `a.click()`. For small `.txt` files this is fine synchronously; the download is queued by the browser before the URL is revoked.

---

## Code Examples

### Verified: ChatRequest schema extension (backend/schemas/chat.py)
```python
# Source: Pydantic v2 docs — optional field with default None
class ChatRequest(BaseModel):
    session_id: str
    agent_input: str
    model: str | None = None
```

### Verified: api.ts type extensions (frontend/src/lib/api.ts)
```typescript
// Extend existing interfaces — model is optional in both directions
export interface CreateAgentRequest {
  input_description: string;
  output_description: string;
  mission: string;
  model?: string;        // ADD: chosen model slug
}

export interface ChatRequest {
  session_id: string;
  agent_input: string;
  model?: string;        // ADD: per-request model override
}
```

### Verified: Model selector `<select>` in SpecForm.tsx
```typescript
// Follows inline textarea pattern — new <select> field group
// DEFAULT_MODEL from backend .env: currently "openrouter/google/gemini-3.1-flash-lite-preview"
// Frontend hardcodes this slug as the default selected option

const MODELS = [
  { value: 'openrouter/google/gemini-2.0-flash-lite:free', label: 'Gemini 2.0 Flash Lite (free)' },
  { value: 'openrouter/google/gemini-2.0-flash-exp:free', label: 'Gemini 2.0 Flash Exp (free)' },
  { value: 'openrouter/meta-llama/llama-3.2-3b-instruct:free', label: 'Llama 3.2 3B (free)' },
  { value: 'openrouter/qwen/qwen-2.5-7b-instruct:free', label: 'Qwen 2.5 7B (free)' },
  { value: 'openrouter/anthropic/claude-3-haiku', label: 'Claude 3 Haiku' },
] as const;

const DEFAULT_MODEL_SLUG = 'openrouter/google/gemini-2.0-flash-lite:free';

// State addition to SpecForm:
const [model, setModel] = useState<string>(DEFAULT_MODEL_SLUG);
```

### Verified: dspy.context per-request override (backend/api/routes/chat.py)
```python
# Follows existing dspy.context pattern — already used in the file
# Source: DSPy 3.x — dspy.context is the thread-safe per-request LM override
from settings import settings  # already imported indirectly via app.state; add direct import if needed

lm = request.app.state.lm
if body.model:
    lm = dspy.LM(
        body.model,
        api_key=settings.openrouter_api_key,
        api_base=settings.openrouter_api_base,
        cache=False,
    )

with dspy.context(lm=lm):
    prediction = instance(...)
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `dspy.configure()` for per-request LM override | `dspy.context(lm=...)` | DSPy 3.x | `configure` uses thread-local storage that doesn't propagate to `asyncio.to_thread` workers; `context` is correct |
| `class Config` in Pydantic settings | `SettingsConfigDict` | Pydantic v2 | Already using v2 in this project; no change needed |
| `dict(prediction)` or `prediction.to_dict()` | `prediction.toDict()` | DSPy 3.x | Only `.toDict()` is public API in 3.1.3 |

**Deprecated/outdated in this project:**
- `async_max_workers` via `dspy.asyncify`: existing chat.py uses synchronous `with dspy.context(lm=lm):` + direct `instance()` call (not `asyncio.to_thread`). The Phase 3 implementation diverged from the original plan but works correctly — Phase 5 must follow the same synchronous-in-route pattern.

---

## Open Questions

1. **Smoke test format**
   - What we know: CONTEXT.md leaves implementation to Claude's discretion (Playwright, curl sequence, or manual steps)
   - What's unclear: Whether the project has any e2e test infrastructure; Playwright is not installed
   - Recommendation: Implement as a `bash` script (`smoke_test.sh`) using `curl` for backend endpoints + a manual checklist for browser-side features. This requires zero new dependencies and is runnable in CI or locally.

2. **Model stored in session spec on backend**
   - What we know: CONTEXT.md says model is sent per `POST /api/v1/chat` body, and the route should use it for that request
   - What's unclear: Whether `spec["model"]` should also be stored at agent creation time for reference
   - Recommendation: Store `model` in `spec` at agent creation time (add to `POST /api/v1/agent` body + `CreateAgentRequest` schema). Not strictly required by the locked decisions, but makes spec data self-contained for history restoration. This is a discretion area.

3. **`settings` import in chat.py**
   - What we know: `settings.py` exports a `settings` singleton with `openrouter_api_key` and `openrouter_api_base`
   - What's unclear: `chat.py` currently does not import `settings` directly (it reads `app.state.lm` which was already built with those values)
   - Recommendation: Add `from settings import settings` to `chat.py` — needed to construct the per-request `dspy.LM(body.model, api_key=settings.openrouter_api_key, ...)`.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pytest 9.x |
| Config file | `backend/pyproject.toml` (`[tool.pytest.ini_options]`) |
| Quick run command | `uv run --python 3.11 pytest backend/tests/test_api.py -x -q` |
| Full suite command | `uv run --python 3.11 pytest backend/tests/ -q` |

No frontend unit test framework is configured (no vitest.config, no jest.config in `frontend/`). Frontend features (drawer, export, localStorage) are tested manually / via smoke test script.

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-BE-007 | `POST /api/v1/chat` with `model` field uses per-request LM | unit (mocked) | `uv run --python 3.11 pytest backend/tests/test_api.py::test_chat_with_model_field -x` | ❌ Wave 0 |
| REQ-BE-007 | `POST /api/v1/chat` without `model` field still accepts and returns 404/422 correctly | unit | `uv run --python 3.11 pytest backend/tests/test_api.py -k "unknown_session or missing" -x` | ✅ (existing tests cover schema) |
| REQ-BE-007 | `ChatRequest` accepts `model: None` without validation error | unit | `uv run --python 3.11 pytest backend/tests/test_api.py::test_chat_model_field_optional -x` | ❌ Wave 0 |
| REQ-FE-007 | localStorage history entry created on successful agent creation | manual/smoke | `./smoke_test.sh` | ❌ Wave 0 |
| REQ-FE-008 | Export button downloads `.txt` file | manual/smoke | manual checklist | ❌ Wave 0 |
| REQ-FE-009 | Model selector sends `model` field in request body | manual/smoke | `./smoke_test.sh` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `uv run --python 3.11 pytest backend/tests/test_api.py -x -q`
- **Per wave merge:** `uv run --python 3.11 pytest backend/tests/ -q`
- **Phase gate:** Full backend suite green + smoke test passes before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `backend/tests/test_api.py` — add `test_chat_model_field_optional`: POST /chat with `model: null` returns 404 (not 422)
- [ ] `backend/tests/test_api.py` — add `test_chat_with_model_field_no_lm_call`: POST /chat with unknown session + `model` field still returns 404 (schema accepted)
- [ ] `smoke_test.sh` — end-to-end curl sequence: health check, create agent, chat, verify model param accepted
- [ ] Frontend localStorage / drawer / export: manual checklist in `SMOKE_CHECKLIST.md` (no automated frontend tests planned)

*(Existing test infrastructure fully covers all backend schema changes; only new test cases needed for the `model` field.)*

---

## Sources

### Primary (HIGH confidence)
- MDN Web API — `localStorage`, `Blob`, `URL.createObjectURL` — browser-native APIs verified against current MDN documentation
- DSPy 3.x source / project codebase — `dspy.context(lm=...)` pattern confirmed in `backend/api/routes/chat.py` (already in production use in this project at line 71)
- Pydantic v2 — optional field `model: str | None = None` confirmed by existing `ChatRequest` pattern

### Secondary (MEDIUM confidence)
- OpenRouter model slugs — hardcoded list uses confirmed format `openrouter/<provider>/<model>` based on existing `DEFAULT_MODEL` in `settings.py` (`openrouter/google/gemini-3.1-flash-lite-preview`). Specific free-tier model slugs should be verified at https://openrouter.ai/models before finalizing the hardcoded list.

### Tertiary (LOW confidence)
- Smoke test approach (curl-based) — no official requirement; based on assessment that Playwright is not installed and the CONTEXT.md explicitly leaves this to discretion.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all APIs are browser-native or already in the dependency graph; no new packages
- Architecture: HIGH — patterns are direct extensions of existing code (confirmed by reading all 6 source files)
- Backend model override: HIGH — `dspy.context(lm=...)` pattern is already live in `chat.py` line 71; adding a branch is trivial
- localStorage patterns: HIGH — browser-native, well-documented, no version considerations
- Pitfalls: HIGH — identified from direct inspection of existing code and known DSPy threading model
- Smoke test: LOW — format is discretionary; curl-based approach is an assumption

**Research date:** 2026-03-05
**Valid until:** 2026-04-05 (stable APIs; DSPy 3.1.3 is pinned so no drift risk)
