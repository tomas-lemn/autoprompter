"""FastAPI application entry point.

Wires the structured agent routes into a running HTTP server.

Lifespan pattern (FastAPI 0.93+):
  - dspy.configure(lm=..., async_max_workers=4) called ONCE at startup
  - AutoPrompter class stored in app.state.autoprompter_class
  - SQLAlchemy-backed AgentStore stored in app.state.agent_store
  - compiled_program_cache stored in memory for hot optimized agents

Error handling:
  - 422: FastAPI/Pydantic automatic (missing/invalid request body)
  - 404: unknown session_id (raised in chat route)
  - 502: LM API failure (raised in chat route)
  - 504: LM timeout (raised in chat route)
  - HTTPException handler normalizes all errors to {"error": ..., "detail": ...}
"""
from __future__ import annotations

from contextlib import asynccontextmanager

import dspy
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from api.routes import agent, chat, home, session
from db.store import SQLAlchemyAgentStore
from modules.agent_namer import AgentNamer
from modules.autoprompter import AutoPrompter
from modules.session_namer import SessionNamer
from modules.optimizer import compile_optimized_program
from settings import settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    """FastAPI lifespan: configure DSPy LM and populate app.state before first request.

    dspy.configure() is called HERE and only here — never at module import time,
    never inside route handlers. This ensures env vars from .env are loaded first
    (pydantic-settings reads .env at Settings() instantiation, which happens at
    module import of settings.py — before lifespan runs).

    async_max_workers=4 per REQ-BE-003. dspy.asyncify propagates this thread pool
    config into worker threads automatically.

    Database resources are initialized here and disposed on shutdown.
    """
    lm = dspy.LM(
        settings.default_model,
        api_key=settings.openrouter_api_key,
        api_base=settings.openrouter_api_base,
        cache=False,  # Don't cache responses — avoids serving stale errors from ~/.dspy_cache
    )
    dspy.configure(lm=lm, async_max_workers=4)

    app.state.lm = lm  # stored so chat route can inject via dspy.context(lm=lm)
    app.state.agent_namer_class = AgentNamer
    app.state.autoprompter_class = AutoPrompter
    app.state.compile_optimized_program = compile_optimized_program
    app.state.session_namer_class = SessionNamer
    engine = create_engine(settings.database_url, pool_pre_ping=True)
    app.state.db_engine = engine
    app.state.db_session_factory = sessionmaker(engine, expire_on_commit=False)
    app.state.agent_store = SQLAlchemyAgentStore(app.state.db_session_factory)
    app.state.compiled_program_cache = {}

    yield
    engine.dispose()


app = FastAPI(
    title="autoprompter",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    """Normalize all HTTPException responses to {"error": ..., "detail": ...} JSON.

    Routes raise HTTPException with detail as a dict (when structured) or a string.
    This handler ensures the response body is always a consistent JSON object.
    """
    if isinstance(exc.detail, dict):
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail, "detail": ""},
    )


@app.get("/health")
async def health(request: Request) -> dict:
    """Health check — returns dspy_loaded=True when AutoPrompter is stored in app.state.

    dspy_loaded reflects whether the AutoPrompter class was successfully imported
    and stored during lifespan startup.
    """
    dspy_loaded = (
        hasattr(request.app.state, "autoprompter_class")
        and request.app.state.autoprompter_class is not None
    )
    return {"status": "ok", "dspy_loaded": dspy_loaded}


app.include_router(agent.router)
app.include_router(chat.router)
app.include_router(home.router)
app.include_router(session.router)
