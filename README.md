# autoprompter

A side-project that serves a DSPy-powered prompt engineering interface as both a web app and a Jupyter notebook. Users construct and iterate on agent prompts through a web UI without needing Jupyter. The backend uses DSPy 3.x with OpenRouter as the LM provider.

## Prerequisites

- [uv](https://docs.astral.sh/uv/) — Python package and project manager (backend)
- [pnpm](https://pnpm.io/) — Node.js package manager (frontend)
- An [OpenRouter](https://openrouter.ai) account with an API key

## First-Run Setup

### 1. Clone the repo

```bash
git clone <repo-url>
cd autoprompter
```

### 2. Copy the env template

```bash
cp .env.example .env
```

### 3. Fill in your API key

Open `.env` and set your OpenRouter API key:

```
OPENROUTER_API_KEY=sk-or-...
```

Get a key at [openrouter.ai/keys](https://openrouter.ai/keys). The `DEFAULT_MODEL` is pre-filled with a free-tier model (`google/gemma-3n-e4b-it:free`) so the app works without spending money during development.

The `PUBLIC_API_URL` variable connects the Astro frontend to the FastAPI backend. Leave it as `http://localhost:8000` for local development.

### 4. Install dependencies

```bash
make install
```

This runs `uv sync --python 3.11` for the backend and `pnpm install` for the frontend.

## Running the Servers

Open two terminals from the repo root:

**Terminal 1 — Backend (port 8000):**

```bash
make backend
```

Starts the FastAPI server with hot-reload at `http://localhost:8000`. Health check: `http://localhost:8000/health`.

**Terminal 2 — Frontend (port 4321):**

```bash
make frontend
```

Starts the Astro dev server at `http://localhost:4321`.

## Available Make Targets

```
make help       Show all targets
make install    Install backend (uv) + frontend (pnpm) dependencies
make backend    Start FastAPI backend on port 8000
make frontend   Start Astro frontend dev server on port 4321
make test       Run backend pytest suite
```

## Monorepo Structure

```
autoprompter/
├── backend/                   # FastAPI + DSPy backend (uv project)
│   ├── pyproject.toml         # Dependencies: dspy==3.1.3, fastapi, uvicorn
│   ├── main.py                # FastAPI app entry point
│   ├── api/routes/prompt.py   # /api/v1 prompt generation route
│   ├── modules/               # DSPy modules (autoprompter.py)
│   ├── schemas/               # Pydantic request/response models
│   └── tests/                 # pytest suite
├── frontend/                  # Astro 5.x + Preact frontend (pnpm project)
│   ├── src/pages/index.astro  # Landing page
│   └── src/lib/api.ts         # Typed API client (wires to backend)
├── notebooks/                 # Jupyter notebooks for DSPy experimentation
├── .env.example               # Copy to .env and fill in OPENROUTER_API_KEY
└── Makefile                   # Dev workflow targets
```

## Environment Variables

| Variable            | Required | Description                                                  |
|---------------------|----------|--------------------------------------------------------------|
| `OPENROUTER_API_KEY`| Yes      | OpenRouter API key — get at [openrouter.ai/keys](https://openrouter.ai/keys) |
| `DEFAULT_MODEL`     | No       | LM model slug (default: `google/gemma-3n-e4b-it:free`)      |
| `PUBLIC_API_URL`    | No       | Frontend→backend URL (default: `http://localhost:8000`)      |
| `ALLOWED_ORIGINS`   | No       | CORS allowed origins (default: `http://localhost:4321`)      |
