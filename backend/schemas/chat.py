"""Pydantic schemas for the /api/v1/chat endpoint."""
from __future__ import annotations

from typing import Union

from pydantic import BaseModel


ChatScalar = Union[str, float, bool]


class ChatRequest(BaseModel):
    session_id: str
    agent_input: dict[str, ChatScalar]
    model: str | None = None


class ChatResponse(BaseModel):
    output: dict[str, object]
    reasoning: str | None = None
    agent_name: str | None = None
    session_name: str | None = None
