# Project Research Summary

**Project:** autoprompter
**Domain:** DSPy-powered LLM agent prompt optimization web interface (FastAPI + Astro)
**Researched:** 2026-02-27
**Confidence:** MEDIUM-HIGH (stack HIGH, features MEDIUM, architecture MEDIUM, pitfalls HIGH)

---

## Executive Summary

Autoprompter is a personal-scale web tool that bridges the gap between Jupyter notebook experimentation and accessible daily use: users type an intention, and a DSPy pipeline auto-generates an optimized LLM agent prompt, returned through a FastAPI API and displayed in an Astro UI. The build is straightforward — 6 MVP features of LOW complexity, a clean monorepo structure, and a well-established technology pairing (FastAPI + Astro) — but DSPy introduces two non-obvious constraints that must be addressed before any route is written: (1) DSPy's sync-only execution model requires wrapping every module call with `dspy.asyncify()` to avoid blocking FastAPI's event loop, and (2) DSPy 3.x is a breaking rewrite of 2.x with a completely different API surface (`dspy.LM`, `dspy.configure`, `dspy.Signature` vs the old `dspy.OpenAI(...)` style). Any documentation, tutorial, or Stack Overflow answer referencing the old API must be ignored.

The recommended approach is a 5-phase build: scaffold the monorepo, build and test the DSPy module in isolation, wrap it in FastAPI with correct async and lifespan patterns, add the Astro frontend, then wire everything end-to-end. This order is dictated by the architecture's dependency chain — the DSPy module is the project's core artifact and every downstream layer depends on it being correct and isolated. The notebook-sync pattern (the developer manually copies a stable `AutoPrompter` class from the notebook to `backend/modules/autoprompter.py`) is the project's most distinctive architectural choice and also its most fragile: if the class is defined in a notebook cell instead of an importable `.py` file, the notebook and server will inevitably drift.

The primary risks are all preventable if addressed in the correct phase. DSPy optimizer runs must never appear in a request handler (they belong in an offline notebook workflow, output saved to JSON, loaded at server startup). The API key must never touch the Astro bundle. CORS must be configured from an environment variable from day one. Error handling around DSPy calls must be written at the same time as the routes — not added later. None of these are difficult fixes individually; the risk is assuming they can be deferred and then forgetting them.

---

## Key Findings

### Recommended Stack

The stack is dictated by the project constraints (FastAPI, Astro, uv, pnpm) and validated by research. Python 3.12 is the correct runtime — DSPy 3.x supports 3.10–3.14 but 3.12 is the current stable LTS with the best tooling. DSPy 3.1.3 is the latest release (verified Feb 2026) and represents a major rewrite from 2.x. FastAPI 0.133.1 (Feb 2026) with Pydantic v2 built in is the correct backend. Astro 5.18.0 (Feb 2026) is the correct frontend — v6 is in beta and must not be used. Preact (via `@astrojs/preact`) is the correct choice for interactive islands over React: 3KB vs 40KB, same JSX/hooks API, and the UI is simple enough that React's ecosystem depth adds no value.

**Core technologies:**
- Python 3.12: backend runtime — stable LTS, best DSPy 3.x compatibility
- DSPy 3.1.3: prompt optimization pipeline — the project's core; 3.x API is a breaking rewrite from 2.x
- FastAPI 0.133.1 + Pydantic v2: API framework — async-native, auto-docs, type-safe I/O built in
- uvicorn (via `fastapi[standard]`): ASGI server — pulled in automatically with the standard FastAPI install
- pydantic-settings: config and env management — type-safe, replaces python-dotenv entirely
- Astro 5.18.0: frontend framework — zero JS by default, islands architecture hydrates only what needs it
- Preact (via `@astrojs/preact`): interactive island components — 3KB, same API as React, correct for this UI scale
- nanostores + `@nanostores/preact`: cross-island state if needed — 265 bytes, Astro-recommended
- uv: Python packaging — replaces pip/poetry; `uv.lock` must be committed
- pnpm: Node packaging — strict dependency resolution; `pnpm-lock.yaml` must be committed

**Critical version note:** `dspy.asyncify()` is the mandatory wrapper for all DSPy calls in async FastAPI routes. Without it, DSPy's synchronous execution blocks the event loop. This is not optional. Wrap once at startup, not per-request.

### Expected Features

The MVP scope is intentionally tight: 6 features, all LOW complexity, forming an atomic interaction loop. The dependency chain is strict — output display cannot exist without submit, error handling, and loading state. Build them as a unit.

**Must have (table stakes — v1 launch):**
- Intention input field — the single user entry point; without it, there is no product
- Submit / generate button with loading state — explicit trigger; disable during in-flight request to prevent double-submit
- Generated prompt display — core output; monospace font; read-only
- Error state display — LLM calls fail; users must see a human-readable message, not a 500
- Copy-to-clipboard button — the first action every user takes after getting a result; native Clipboard API, zero backend cost
- Basic responsive layout — desktop-first for developer users; Astro handles this naturally

**Should have (add after v1 is validated):**
- Session history in localStorage — zero backend cost; stores last N intention/prompt pairs
- Export as text/markdown — Blob API download; trivial; adds immediately when users ask how to save
- Notebook-sync status indicator — shows which notebook version the server is running; informational only
- Model/parameter selector — expose DSPy's multi-provider support; add when comparison is needed

**Defer to v2+:**
- Side-by-side diff view — valuable for iteration but requires session history first; MEDIUM complexity
- Prompt metadata display — power-user feature; requires API schema changes to surface DSPy internals
- Batch evaluation / A/B testing — this is a different product (Promptfoo territory); not in scope

**Anti-features (explicitly reject):** user auth, database-backed history, collaborative editing, agent execution/testing, streaming output, fine-tuning workflows.

### Architecture Approach

This is a monorepo with two top-level packages (`backend/` and `frontend/`) and a `notebook/` directory at the repo root. The notebook is a first-class project artifact — its placement at the root signals its source-of-truth status. The DSPy module (`backend/modules/autoprompter.py`) is isolated from HTTP concerns; routes only call it and map results. DSPy is configured once at startup via FastAPI's `lifespan` context manager — never per-request, never at import time. All frontend API calls are centralized in `frontend/src/lib/api.ts`.

**Major components:**
1. `notebook/autoprompter.ipynb` — DSPy experimentation and optimization source of truth; not deployed
2. `backend/modules/autoprompter.py` — the `AutoPrompter` DSPy module class; synced manually from notebook; no HTTP imports
3. `backend/schemas/prompt.py` — Pydantic request/response models; defines the API contract
4. `backend/api/routes/prompt.py` — FastAPI router; `POST /api/v1/generate-prompt`; calls module, maps result
5. `backend/main.py` — FastAPI app assembly; CORS middleware (first), lifespan (DSPy config + module init)
6. `frontend/src/lib/api.ts` — typed fetch wrapper; single source of truth for backend URL
7. `frontend/src/components/PromptForm.astro` — intention input and submit; uses `client:load` for interactivity
8. `frontend/src/components/PromptResult.astro` — output display; copy button; static once rendered

**Notebook-sync protocol (critical pattern):** the developer extracts the stable `AutoPrompter` class from a notebook cell into `backend/modules/autoprompter.py`. The notebook then imports from this file rather than defining the class inline. This makes drift structurally impossible — both the notebook experiment and the server use the same importable artifact.

### Critical Pitfalls

Research identified 5 critical pitfalls and 5 moderate pitfalls. The critical ones cluster in two phases: Project Setup and Backend Foundation. They must be addressed in the correct order — deferring any of them creates high-recovery-cost debt.

1. **DSPy optimizer inside a request handler** — never. Optimizers take minutes. Run offline in the notebook, save with `program.save("optimized.json")`, load at startup with `program.load()` in the lifespan context. This must be established in Backend Foundation before any routes are wired.

2. **`dspy.configure()` called from a worker thread or per-request** — DSPy's settings singleton has thread ownership. Calling it outside the main thread raises `RuntimeError` under concurrent load. Call it exactly once in the lifespan startup on the main thread. Use `dspy.context()` for any per-request LM overrides.

3. **DSPy synchronous call in an async route** — blocks the entire event loop. Always: `async_program = dspy.asyncify(program)` at startup, then `result = await async_program(intention=...)` in the route. Wrap once, reuse.

4. **DSPy 3.x vs 2.x API confusion** — these are completely different libraries. Ignore any resource using `dspy.OpenAI(...)` or `dspy.settings.configure()` — that is 2.x. The 3.x API is `dspy.LM("openai/gpt-4o-mini")` and `dspy.configure(lm=lm)`. Pin `dspy==3.1.3` in `pyproject.toml` on day one.

5. **CORS wildcard leaking to production** — `allow_origins=["*"]` during dev gets committed and deployed. Use `ALLOWED_ORIGINS` environment variable from day one, defaulting to `http://localhost:4321`. CORS middleware must be added first in the middleware stack or error responses will lack CORS headers.

**Additional critical:** API key in source code or committed `.env`. Add `.env` to `.gitignore` on day one. Use `os.environ["OPENAI_API_KEY"]` with no fallback — fail loudly at startup if missing.

---

## Implications for Roadmap

The build order is dictated by the dependency chain in the architecture: DSPy module is the foundation, schemas define the contract, routes consume both, the app assembles everything, and the frontend depends on a known API. There are no circular dependencies and no ambiguous ordering decisions.

### Phase 1: Project Scaffold

**Rationale:** All downstream work depends on the monorepo structure, toolchain configuration, and environment setup being correct. This phase has no business logic but prevents a class of structural problems if deferred. Version pinning and secrets hygiene must happen here — not as a cleanup step later.

**Delivers:** Runnable monorepo skeleton. `uv init`, `pyproject.toml` with DSPy pinned to `3.1.3`, `pnpm create astro@latest`, directory structure matching the architecture design (`backend/modules/`, `backend/api/routes/`, `backend/schemas/`, `backend/tests/`, `frontend/src/lib/`, `frontend/src/components/`), `.env.example`, `.env` in `.gitignore`, `PUBLIC_API_URL` established in Astro env.

**Addresses:** No user-facing features; enables all subsequent phases.

**Avoids:** Pitfall 4 (DSPy version mismatch), Pitfall 5 (CORS wildcard), API key committed to git. Establishes the notebook-sync pattern (module class in `.py` file, not notebook cell) before any DSPy code is written.

**Research flag:** SKIP — standard monorepo scaffold, well-documented uv and pnpm patterns.

---

### Phase 2: DSPy Module (Offline)

**Rationale:** The `AutoPrompter` DSPy module is the project's core artifact. Building and validating it in isolation — without any HTTP layer — means it can be unit-tested with `pytest` before any server code exists. This also forces the correct architecture: the module has no FastAPI imports and can be tested with a plain Python call.

**Delivers:** `backend/modules/autoprompter.py` with a working `AutoPrompter(dspy.Module)` class using DSPy 3.x API (`dspy.Signature`, `dspy.ChainOfThought`). The module runs correctly when called directly: `program = AutoPrompter(); result = program(intention="...")`. Tests in `backend/tests/test_autoprompter.py` verify the module works without a server. If optimizer was run in the notebook, `optimized.json` is saved and the module can load it.

**Uses:** DSPy 3.1.3, Python 3.12, uv, pytest.

**Implements:** Architecture component: `backend/modules/autoprompter.py`.

**Avoids:** Pitfall 1 (optimizer in request handler — the optimizer belongs in the notebook workflow, not here), Pitfall 4 (pinned DSPy version), Anti-Pattern 4 (global dspy.configure in module file — configure is NOT called here; the module is configuration-agnostic).

**Research flag:** LIGHT RESEARCH RECOMMENDED — verify the exact DSPy 3.x `Signature` and `ChainOfThought` API against live docs at dspy.ai before writing module code. The API changed significantly from 2.x and training data may have gaps on edge cases.

---

### Phase 3: FastAPI Backend

**Rationale:** The HTTP adapter layer wraps the DSPy module and exposes it over REST. The lifespan pattern, CORS configuration, async wrapping, and error handling are all established in this phase. Building this before the frontend means the API contract (Pydantic schemas) is defined and testable independently.

**Delivers:** Running FastAPI server at `http://localhost:8000`. Endpoints: `POST /api/v1/generate-prompt` accepting `{"intention": "..."}` and returning `{"agent_prompt": "..."}`. Lifespan context manager that calls `dspy.configure(lm=lm)` once, instantiates `AutoPrompter`, wraps with `dspy.asyncify`, stores in `app.state`. CORS middleware configured from `ALLOWED_ORIGINS` env var. Structured error handling around all DSPy calls. `GET /health` endpoint. Integration tests using `httpx.AsyncClient`.

**Uses:** FastAPI 0.133.1, Pydantic v2, pydantic-settings, uvicorn, DSPy `dspy.asyncify`.

**Implements:** Architecture components: `backend/schemas/prompt.py`, `backend/api/routes/prompt.py`, `backend/main.py`.

**Avoids:** Pitfall 1 (optimizer in handler), Pitfall 2 (configure from worker thread), Pitfall 3 (asyncify wrapping — `async_max_workers` set explicitly), Pitfall 5 (CORS from env var), Pitfall 9 (error handling written with the routes, not deferred), Pitfall 11 (use lifespan, not deprecated `@app.on_event`).

**Research flag:** SKIP — FastAPI lifespan, CORS, and Pydantic v2 patterns are well-documented and HIGH confidence.

---

### Phase 4: Astro Frontend

**Rationale:** With a running, tested backend API, the frontend can be built against a real contract rather than a mock. The Astro rendering mode (static SSG), island hydration strategy, and `PUBLIC_API_URL` pattern are locked in here. Preact is used only for the interactive form island.

**Delivers:** Running Astro dev server at `http://localhost:4321`. Main page (`index.astro`) with `PromptForm` and `PromptResult` components. `PromptForm` uses `client:load` for interactivity (the only component that needs it). `api.ts` encapsulates all fetch calls with typed request/response, `response.ok` checks, `AbortController` 60-second timeout, and human-readable error messages. Copy-to-clipboard on the result. Loading state (disabled submit button + spinner). Error state display inline. `astro.config.mjs` keeps `output: 'static'` (default) — no SSR adapter.

**Uses:** Astro 5.18.0, Preact, `@astrojs/preact`, `PUBLIC_API_URL` env var.

**Implements:** Architecture components: `frontend/src/lib/api.ts`, `frontend/src/components/PromptForm.astro`, `frontend/src/components/PromptResult.astro`, `frontend/src/pages/index.astro`.

**Avoids:** Pitfall 7 (wrong Astro rendering mode), Pitfall 10 (client:load on everything — only the form gets it), Pitfall 12 (hardcoded localhost port — use PUBLIC_API_URL), Anti-Pattern 3 (SSR fetch for user-triggered interaction).

**Features delivered (MVP):** intention input field, submit with loading state, generated prompt display, error state display, copy-to-clipboard, basic responsive layout.

**Research flag:** SKIP — Astro islands, client directives, and Preact integration are well-documented HIGH confidence patterns.

---

### Phase 5: End-to-End Integration and Smoke Test

**Rationale:** The two running servers (FastAPI on 8000, Astro on 4321) need to be verified together. This phase confirms CORS is correct in the browser (not just in tests), the full request lifecycle works, and basic UX flows function as expected. It also produces the dev-run scripts so the project is usable day-to-day.

**Delivers:** `Makefile` or `justfile` with `make dev-backend` and `make dev-frontend` commands. Smoke test: submit an intention through the browser, confirm generated prompt appears, confirm copy-to-clipboard works, confirm error state triggers on invalid input. Confirmed: no `allow_origins=["*"]` in committed code, no API key in git history, CORS headers present on error responses, JS payload under 50KB in Lighthouse, notebook and API produce identical output for the same input.

**Avoids:** All "Looks Done But Isn't" checklist items from PITFALLS.md.

**Research flag:** SKIP — integration testing and smoke testing are standard.

---

### Phase Ordering Rationale

- **Scaffold before DSPy:** Toolchain setup, version pinning, and secrets hygiene cannot be retrofitted without risk. Establish them first.
- **DSPy module before FastAPI:** The module is the dependency; the route is the consumer. Building the consumer first means testing against an unknown API surface.
- **FastAPI before Astro:** The API contract (schemas) must be defined before the frontend can call it with correct types. Building against a running backend eliminates mock drift.
- **E2E last:** Integration only makes sense when both halves exist. The smoke test confirms the seams, not the components.
- **Async pattern in Phase 3, not Phase 2:** `dspy.asyncify` is a FastAPI concern, not a DSPy module concern. The module stays sync; the route wraps it. This preserves the clean module isolation.

### Research Flags

Phases needing deeper research before or during planning:
- **Phase 2 (DSPy Module):** Verify exact DSPy 3.x `Signature`, `ChainOfThought`, and `Module.forward()` API against live docs at dspy.ai. Training data may have gaps on 3.x-specific edge cases (especially around `dspy.Prediction` field access patterns and optimizer save/load format). Run `uv add dspy==3.1.3` and inspect the installed API before writing module code.

Phases with standard patterns (skip research-phase):
- **Phase 1 (Scaffold):** uv and pnpm scaffold commands are stable and well-documented.
- **Phase 3 (FastAPI):** FastAPI lifespan, CORS, Pydantic v2, and asyncify patterns are HIGH confidence from official docs.
- **Phase 4 (Astro):** Astro 5.x islands, client directives, and Preact integration are HIGH confidence from official docs.
- **Phase 5 (E2E):** Standard smoke testing; no novel patterns.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified against PyPI and official release pages (Feb 2026). Package names, compatibility matrix, and installation commands confirmed. The one uncertainty is Astro 6 not being production-ready — v5.18.0 is the confirmed correct target. |
| Features | MEDIUM | Web search unavailable during research; findings based on training data and PROJECT.md. Feature scope is small enough that this is low-risk — the danger is over-scoping, not under-scoping, and the research is appropriately conservative. Verify DSPy optimizer metadata structure against live docs before implementing Prompt Metadata Display (v1.x feature). |
| Architecture | MEDIUM | FastAPI and Astro patterns are HIGH confidence. DSPy-specific serving patterns (asyncify, lifespan integration, save/load lifecycle) are MEDIUM — the library evolves quickly and production case studies are limited. The notebook-sync pattern (shared `.py` module) has no standard prior art but is logically sound. |
| Pitfalls | HIGH | DSPy async/global state pitfalls sourced from official DSPy deployment tutorial and confirmed GitHub issues. FastAPI CORS and lifespan pitfalls sourced from official FastAPI docs. The thread-safety pitfall (dspy.configure from worker thread) is confirmed against DSPy's singleton architecture. |

**Overall confidence:** MEDIUM-HIGH

### Gaps to Address

- **DSPy 3.x Prediction field access:** How `dspy.Prediction` fields are named and accessed after a `ChainOfThought` call may differ from training data. Verify `result.agent_prompt` vs `result.completions.agent_prompt` vs other access patterns against live DSPy 3.x docs before writing the route's response mapping.

- **DSPy optimizer save format in 3.x:** PITFALLS.md references `save_program=False` and `.json` saves — verify this flag exists in 3.x API (it may have changed). Use `program.save("file.json")` and confirm the saved format before building the load-at-startup pattern.

- **`dspy.asyncify` thread pool configuration in 3.x:** The `async_max_workers` parameter may be on `dspy.configure()` or on `dspy.asyncify()` directly — confirm against 3.x docs before writing the lifespan setup.

- **Astro `PUBLIC_API_URL` in static mode:** Confirm that `import.meta.env.PUBLIC_API_URL` in a `<script>` tag inside an `.astro` file is inlined at build time (correct for static mode). If the backend URL needs to be runtime-configurable, SSR mode would be required — but for a single-developer local tool, build-time inlining is acceptable.

---

## Sources

### Primary (HIGH confidence)
- https://pypi.org/project/dspy/ — DSPy 3.1.3 version, Python requirements, release date
- https://dspy.ai/tutorials/deployment/ — DSPy + FastAPI deployment pattern, `dspy.asyncify` usage
- https://dspy.ai/api/utils/asyncify/ — `dspy.asyncify` function signature
- https://dspy.ai/tutorials/async/ — Async execution patterns
- https://dspy.ai/tutorials/saving/ — Program save/load lifecycle, version compatibility warnings
- https://pypi.org/project/fastapi/ — FastAPI 0.133.1 version, release date
- https://fastapi.tiangolo.com/tutorial/cors/ — CORS middleware configuration and ordering
- https://fastapi.tiangolo.com/advanced/events/ — Lifespan events, startup singleton pattern
- https://fastapi.tiangolo.com/advanced/settings/ — pydantic-settings official recommendation
- https://github.com/withastro/astro/releases — Astro 5.18.0 version
- https://docs.astro.build/en/concepts/islands/ — Hydration directives, client:load vs client:idle
- https://docs.astro.build/en/install-and-setup/ — Astro pnpm setup, Node.js requirements
- https://docs.astro.build/en/guides/integrations-guide/preact/ — Official @astrojs/preact integration
- https://docs.astral.sh/uv/guides/projects/ — uv project setup commands
- https://docs.pydantic.dev/latest/concepts/pydantic_settings/ — pydantic-settings BaseSettings API

### Secondary (MEDIUM confidence)
- https://dspy.ai/ — DSPy 3.x configuration API (`dspy.LM`, `dspy.configure`, `dspy.Signature`)
- https://github.com/stanfordnlp/dspy/issues/1786 — async LM support history
- https://msaug.dev/blog/using-dspy/ — sync/async drift, production patterns
- https://medium.com/firebird-technologies/building-production-ready-ai-agents-llm-programs-with-dspy-tips-and-code-snippets-05d80ffc3933 — configuration and thread safety
- https://blog.logrocket.com/hybrid-rendering-astro-guide/ — SSG vs SSR rendering mode choice
- LangSmith, Agenta, PromptLayer, Promptfoo feature sets — training knowledge, competitor analysis
- PROJECT.md — project constraints and scope (HIGH confidence as primary source for feature decisions)

### Tertiary (LOW confidence — needs validation during implementation)
- Notebook-to-module sync pattern — no standard prior art; designed for this project's constraint set
- DSPy optimizer metadata structure (for future Prompt Metadata Display feature) — verify against live DSPy 3.x docs before implementing

---
*Research completed: 2026-02-27*
*Ready for roadmap: yes*
