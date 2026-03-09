# Phase 5 — Manual Frontend Smoke Checklist

Complete after running `smoke_test.sh` (backend checks) and after starting both servers locally.

**Prerequisites:** Backend running (`uv run uvicorn main:app --app-dir backend --reload`) and frontend running (`pnpm dev` in `frontend/`).

---

## Model Selector

- [ ] Visit http://localhost:4321 — spec form loads
- [ ] "Model" dropdown is visible below the three spec textareas
- [ ] Dropdown default selection matches the backend DEFAULT_MODEL slug
- [ ] Dropdown contains at least 3 model options
- [ ] Submit form with non-default model selected → navigates to /chat
- [ ] Open DevTools → Network → find POST /api/v1/chat → verify `model` field is present in request body with the selected slug

---

## History Drawer — Spec Form Page (index.astro)

- [ ] History button/icon is visible in the SpecForm header
- [ ] Clicking history button opens the drawer (slides in from right)
- [ ] Backdrop is present; clicking outside drawer closes it
- [ ] Close button inside drawer closes it
- [ ] Create an agent successfully → open history drawer → new entry appears with timestamp
- [ ] Maximum 20 entries enforced (create 21 agents, verify oldest is evicted)

---

## History Drawer — Chat Page (chat.astro)

- [ ] History button/icon is visible in the ChatApp header
- [ ] Same drawer open/close behavior as spec form page
- [ ] History entry from agent creation is visible in drawer
- [ ] Clicking a history entry navigates to /chat?session=<id>
- [ ] On navigation: prior messages are restored in the message list immediately

---

## Session Expired / Recreate Agent

- [ ] Restart the backend (kills all sessions)
- [ ] Navigate to a URL from a prior session (e.g. /chat?session=<old-id>)
- [ ] Prior messages are restored from localStorage (visible immediately)
- [ ] Send a message → toast appears: "Session expired — the server may have restarted"
- [ ] "Recreate agent" button appears (in toast or below it)
- [ ] Click "Recreate agent" → navigates to / with spec form pre-filled with original spec fields

---

## Export Conversation

- [ ] On /chat page, after at least one exchange, export button is visible
- [ ] Clicking export button downloads a .txt file
- [ ] File name matches pattern `autoprompter-<timestamp>.txt`
- [ ] File content is formatted as `User: ...\n\nAgent: ...\n\n` per turn
- [ ] File contains all messages in the conversation (not just the last one)

---

## Security / No Key Leak

- [ ] Open DevTools → Network → inspect any request — no OPENROUTER_API_KEY in request headers or body
- [ ] Open DevTools → Sources → search bundle for key pattern — no API key visible

---

*Sign off: [ ] All items checked — Phase 5 frontend complete*
