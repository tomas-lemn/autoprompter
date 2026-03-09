# autoprompter

## What This Is

A web interface for DSPy-powered automatic prompt construction for LLM agents.
Users provide an "intention" (what they want an agent to do) and the system
auto-generates and optimizes a prompt using DSPy. Served as a FastAPI backend
with an Astro frontend, mirroring logic developed in a companion Jupyter notebook.

## Core Value

Users can construct and iterate on agent prompts through a web interface
without needing Jupyter — the web app is the accessible face of notebook logic.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] User can input an intention and receive an auto-generated agent prompt
- [ ] Web interface mirrors the DSPy pipeline developed in the companion notebook
- [ ] FastAPI backend exposes DSPy logic as an API
- [ ] Astro frontend provides the user-facing interface

### Out of Scope

- Real-time collaborative editing — single-user tool, complexity not justified
- User authentication — personal side-project, no multi-user needs for v1
- Mobile-native app — web-first; responsive design sufficient

## Context

The project follows a notebook-first development model:
- User builds and experiments with DSPy prompt optimization logic in Jupyter
- Web app periodically syncs with notebook, exposing the latest working logic
- FastAPI wraps DSPy module calls; Astro provides the UI layer
- Syncing is manual and driven by the user when notebook logic stabilizes

DSPy (Declarative Self-Improving Python) provides the framework for defining
prompt optimization pipelines. The "autoprompter" is essentially a DSPy
module that takes an intention string and produces an optimized prompt.

## Constraints

- **Tech stack**: FastAPI (Python) + Astro (TypeScript) — no deviations
- **Python packaging**: uv — not pip, not poetry, not conda
- **TypeScript packaging**: pnpm — not npm, not yarn
- **Architecture**: notebook is source of truth for DSPy logic; web app is consumer
- **Scope**: small side-project, keep it lean — Quick depth planning

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| FastAPI over Flask/Django | Async-native, auto OpenAPI docs, Pydantic integration | — Pending |
| Astro over Next.js/Remix | Minimal JS by default, content-first, simple for small UIs | — Pending |
| uv over pip/poetry | Fast, modern Python packaging, lock file support | — Pending |
| pnpm over npm/yarn | Disk-efficient, strict by default | — Pending |
| Notebook-first model | User owns DSPy experimentation; web is exposure layer | — Pending |

---
*Last updated: 2026-02-27 after initialization*
