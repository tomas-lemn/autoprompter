"""FastAPI application entry point.

Phase 1 placeholder — real routes and lifespan wired in Phase 3.
"""
from fastapi import FastAPI

app = FastAPI(title="autoprompter", version="0.1.0")


@app.get("/health")
async def health() -> dict:
    """Health check — placeholder until Phase 3 wires DSPy module."""
    return {"status": "ok", "dspy_loaded": False}
