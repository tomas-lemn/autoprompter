---
phase: 5
slug: optional-features
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-05
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pytest 9.x |
| **Config file** | `backend/pyproject.toml` (`[tool.pytest.ini_options]`) |
| **Quick run command** | `uv run --python 3.11 pytest backend/tests/test_api.py -x -q` |
| **Full suite command** | `uv run --python 3.11 pytest backend/tests/ -q` |
| **Estimated runtime** | ~5 seconds |

No frontend unit test framework is configured. Frontend features (drawer, export, localStorage, model selector) are tested manually via smoke test checklist.

---

## Sampling Rate

- **After every task commit:** Run `uv run --python 3.11 pytest backend/tests/test_api.py -x -q`
- **After every plan wave:** Run `uv run --python 3.11 pytest backend/tests/ -q`
- **Before `/gsd:verify-work`:** Full backend suite green + smoke test checklist passed
- **Max feedback latency:** ~5 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 05-01-01 | 01 | 1 | REQ-BE-007 | unit | `uv run --python 3.11 pytest backend/tests/test_api.py::test_chat_model_field_optional -x` | ❌ Wave 0 | ⬜ pending |
| 05-01-02 | 01 | 1 | REQ-BE-007 | unit | `uv run --python 3.11 pytest backend/tests/test_api.py::test_chat_with_model_field -x` | ❌ Wave 0 | ⬜ pending |
| 05-02-01 | 02 | 1 | REQ-FE-009 | manual | `SMOKE_CHECKLIST.md` → model selector section | ❌ Wave 0 | ⬜ pending |
| 05-02-02 | 02 | 1 | REQ-FE-007 | manual | `SMOKE_CHECKLIST.md` → history drawer section | ❌ Wave 0 | ⬜ pending |
| 05-03-01 | 03 | 2 | REQ-FE-008 | manual | `SMOKE_CHECKLIST.md` → export section | ❌ Wave 0 | ⬜ pending |
| 05-03-02 | 03 | 2 | REQ-FE-007/009 | manual+curl | `smoke_test.sh` e2e run | ❌ Wave 0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/tests/test_api.py` — add `test_chat_model_field_optional`: POST /chat with `model: null` returns 404 (not 422)
- [ ] `backend/tests/test_api.py` — add `test_chat_with_model_field`: POST /chat with unknown session + `model` field returns 404 (schema accepted, not rejected)
- [ ] `smoke_test.sh` — end-to-end curl sequence: health check → create agent → chat → verify model param accepted → verify 404 on unknown session
- [ ] `SMOKE_CHECKLIST.md` — manual checklist for: model selector UX, history drawer on both pages, export download, session restore, session-expired recreate flow

*Existing backend test infrastructure covers all other schema changes (no other Wave 0 gaps).*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| History drawer slide-out on index.astro | REQ-FE-007 | No frontend test framework | Click history button in header; verify drawer opens and shows entries |
| History drawer slide-out on chat.astro | REQ-FE-007 | No frontend test framework | Same as above from chat page |
| localStorage entry created after agent creation | REQ-FE-007 | No frontend test framework | Open DevTools → Application → localStorage; verify `autoprompter_history` key after form submit |
| Click history entry → restores messages | REQ-FE-007 | No frontend test framework | Click entry; verify prior messages appear in chat |
| Session expired → recreate button pre-fills spec form | REQ-FE-007 | No frontend test framework | Restart backend; navigate to old session URL; verify toast + recreate button; click recreate; verify form pre-filled |
| Export downloads .txt file | REQ-FE-008 | No frontend test framework | Click export; verify file downloaded with correct name and content |
| Model selector sends correct slug | REQ-FE-009 | No frontend test framework | Open DevTools → Network; submit form with non-default model; verify `model` field in POST /api/v1/chat body |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
