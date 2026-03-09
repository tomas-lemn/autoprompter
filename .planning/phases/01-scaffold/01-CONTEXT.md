# Phase 1: Scaffold - Context

**Gathered:** 2026-02-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Set up a working monorepo so both servers (FastAPI backend + Astro frontend) can be started from a clean checkout, secrets live in `.env`, and the directory structure establishes the notebook-sync protocol. No business logic — pure infrastructure.

**Notebook status:** `notebooks/autoprompter.ipynb` already exists at this path (user added it). Architecture plan called for `notebook/` (singular) but we adapt to the existing `notebooks/` location — no change needed.

</domain>

<decisions>
## Implementation Decisions

### Dev workflow
- **Launch method:** Separate terminals — `uv run uvicorn ...` in one, `pnpm dev` in the other
- **Convenience scripts:** Makefile at repo root with targets: `make backend`, `make frontend`, `make install`
- **Frontend→backend connection:** `PUBLIC_API_URL=http://localhost:8000` in `.env` (Astro reads this as `import.meta.env.PUBLIC_API_URL`)
- **Ports:** Backend on 8000 (FastAPI default), frontend on 4321 (Astro default) — no changes

### LM provider configuration
- **Provider:** OpenRouter only — single `OPENROUTER_API_KEY` in `.env`
- **No OpenAI or Anthropic direct keys** — everything goes through OpenRouter
- **Default model:** A free OpenRouter model (planner selects a good current free option — e.g., `openrouter/google/gemma-3n-e4b-it:free` or similar)
- **Model env var:** `DEFAULT_MODEL` in `.env` / `.env.example`
- **Key documentation:** README only (setup section with link to openrouter.ai)

### Backend structure (full layers from day 1)
- `backend/` full layout at scaffold time:
  ```
  backend/
  ├── pyproject.toml          # uv project, dspy pinned exact version
  ├── uv.lock
  ├── main.py                 # FastAPI app entry point (placeholder)
  ├── api/
  │   ├── __init__.py
  │   └── routes/
  │       ├── __init__.py
  │       └── prompt.py       # placeholder (pass or TODO comment)
  ├── modules/
  │   ├── __init__.py
  │   └── autoprompter.py     # placeholder class (to be filled in Phase 2)
  ├── schemas/
  │   ├── __init__.py
  │   └── prompt.py           # placeholder Pydantic models
  └── tests/
      └── conftest.py         # empty conftest, establishes test root
  ```
- No real logic in Phase 1 — just the file structure with `__init__.py` files and comment placeholders
- `dspy` pinned to exact version in `pyproject.toml`

### Frontend structure
- Initialize Astro project with `pnpm create astro` using minimal/empty template
- Add `@astrojs/preact` integration
- Create `src/lib/` directory with `api.ts` placeholder file (comment: "API client — Phase 4")
- No component pre-creation — Phase 4 creates PromptForm, PromptResult

### Claude's Discretion
- Exact Makefile syntax and additional targets beyond `backend`, `frontend`, `install`
- `.gitignore` contents beyond `.env` and standard Python/Node entries
- Whether to add a root `README.md` with setup instructions (recommended yes)
- Astro template choice during `pnpm create astro` (empty/minimal)
- `.env.example` comment style

</decisions>

<specifics>
## Specific Ideas

- OpenRouter enables access to free-tier models — default should be one of those free models so the app runs without spending money during development
- User wants Docker containerization in the future — structure choices should not prevent Dockerization later (no path assumptions baked into code)

</specifics>

<deferred>
## Deferred Ideas

- **Docker/containerization** — User mentioned this as a future goal. A `Dockerfile` for the backend and a `docker-compose.yml` could come in a future phase or after v1 is working. Note: choosing `backend/` as a separate uv project makes it easy to Dockerize later.

</deferred>

---

*Phase: 01-scaffold*
*Context gathered: 2026-02-27*
