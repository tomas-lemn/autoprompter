---
phase: 4
slug: astro-frontend-core
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-05
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | None (no vitest/playwright configured) — `astro check` for TypeScript only |
| **Config file** | none — Wave 0 establishes directory structure |
| **Quick run command** | `cd frontend && pnpm check` |
| **Full suite command** | `cd frontend && pnpm check` + manual browser smoke test |
| **Estimated runtime** | ~5 seconds (type-check only) |

**Note:** Preact islands require a DOM environment (jsdom) for unit testing. Setting up vitest + @preact/testing-library is Phase 5 scope. For this phase: TypeScript type-checking is the automated gate; browser smoke tests are the functional gate.

---

## Sampling Rate

- **After every task commit:** Run `cd frontend && pnpm check`
- **After every plan wave:** Run `cd frontend && pnpm check` + manual browser smoke test
- **Before `/gsd:verify-work`:** Full suite (type-check clean) + browser smoke test passing
- **Max feedback latency:** ~5 seconds (type-check)

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 4-01-01 | 01 | 1 | REQ-FE-001, REQ-FE-002, REQ-FE-006 | type-check + manual | `cd frontend && pnpm check` | ❌ Wave 0 | ⬜ pending |
| 4-01-02 | 01 | 1 | REQ-FE-003, REQ-FE-004, REQ-FE-005, REQ-FE-006 | type-check + manual | `cd frontend && pnpm check` | ❌ Wave 0 | ⬜ pending |
| 4-02-01 | 02 | 2 | REQ-FE-001..006 | type-check + manual | `cd frontend && pnpm check` | ❌ Wave 0 | ⬜ pending |
| 4-02-02 | 02 | 2 | REQ-FE-001..006 | type-check + manual | `cd frontend && pnpm check` | ❌ Wave 0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `frontend/src/components/` directory — does not exist; must be created
- [ ] `frontend/src/components/SpecForm.tsx` — covers REQ-FE-001, REQ-FE-002, REQ-FE-003, REQ-FE-006
- [ ] `frontend/src/components/ChatApp.tsx` — covers REQ-FE-004, REQ-FE-005, REQ-FE-003, REQ-FE-006
- [ ] `frontend/src/pages/chat.astro` — does not exist; must be created

*All Wave 0 items are created as part of plan execution (not a separate Wave 0 plan — the components ARE the deliverables).*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Spec form renders with 3 textareas and placeholder text | REQ-FE-001 | DOM rendering — no test framework | Open http://localhost:4321, verify 3 labeled textareas with placeholder text |
| Create Agent button submits form, navigates to /chat?session=... | REQ-FE-002 | Network + navigation — no test framework | Fill form, click Create Agent (with backend running), verify redirect to /chat?session=<uuid> |
| Loading spinner shown during POST /agent and POST /chat | REQ-FE-003 | Visual timing — hard to automate | Observe button disables and shows spinner; observe send button disables during chat |
| Chat bubbles show user right, agent left | REQ-FE-004 | Visual layout | Send a message, verify user bubble on right, agent bubble on left |
| Reasoning toggle shows/hides reasoning text | REQ-FE-005 | DOM interaction | Click "Show reasoning" on agent bubble, verify reasoning text appears; click again, verify hidden |
| Toast error appears on 502/504/network failure | REQ-FE-006 | Network error simulation | Stop backend, submit form, verify toast with error message appears |
| Missing session redirects to / | Architecture | Navigation | Navigate to /chat (no query param), verify redirect to / |
| Stale session toast + New Agent highlighted on 404 | Architecture | Network + visual | After server restart, send chat, verify toast "Session expired" and highlighted button |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
