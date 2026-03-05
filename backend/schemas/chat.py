"""Pydantic schemas for the /api/v1/chat endpoint.

ChatResponse is NOT a fixed Pydantic model. The /chat endpoint returns
prediction.toDict() directly — field names depend on the dynamic DSPy Signature
(always includes 'reasoning' and 'agent_output' from ChainOfThought, but may
include additional fields). FastAPI auto-serializes the plain dict.
"""
from __future__ import annotations

from pydantic import BaseModel


class ChatRequest(BaseModel):
    session_id: str
    agent_input: str
    model: str | None = None
