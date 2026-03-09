# AGENTS.md

## Purpose

This repo contains a notebook-informed DSPy app with a FastAPI backend and an Astro/Preact frontend. When changing behavior, treat the shipped code as authoritative over older planning notes.

## Architecture Rules

- Keep DSPy logic in `backend/modules/`, not inside route files.
- Do not call `dspy.configure()` inside `backend/modules/autoprompter.py`.
- Configure the LM only in FastAPI startup/lifespan code.
- Keep FastAPI routes thin: validate input, load session state, call the module, map errors.
- Treat backend sessions as in-memory only unless persistence is explicitly added.

## Backend Conventions

- Use Pydantic models in `backend/schemas/` for request bodies.
- Preserve the current two-step API shape: create session first, then chat with `session_id`.
- If you add route behavior, update tests in `backend/tests/`.
- Prefer typed Python signatures and concise docstrings.

## Frontend Conventions

- Keep API calls centralized in `frontend/src/lib/api.ts`.
- Use Preact function components and hooks.
- Prefer local component state over introducing global state.
- Preserve the current Astro shell + island model.
- If UI behavior changes, keep localStorage history and session recreation flows coherent.

## Planning Folder

- `.planning/` is useful context, especially `PROJECT.md`, `ROADMAP.md`, `STATE.md`, and `research/SUMMARY.md`.
- Some entries are historical and may not match the current implementation.
- Before implementing a change, verify whether the plan or the source code is newer.

## Workflow

- Use `make install`, `make backend`, `make frontend`, and `make test` as the default commands.
- Use `smoke_test.sh` for quick backend validation when the server is running.
- Update `README.md` when changing public behavior, setup, or architecture.

## Documentation Expectations

- Document real endpoints and real UI behavior only.
- Call out stale or historical planning notes when they could confuse contributors.
- Keep README focused on architecture, setup, commands, and current behavior.
