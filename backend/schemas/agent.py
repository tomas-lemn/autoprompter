"""Pydantic schemas for the /api/v1/agent endpoint."""
from __future__ import annotations

from pydantic import BaseModel


class CreateAgentRequest(BaseModel):
    input_description: str
    output_description: str
    mission: str


class CreateAgentResponse(BaseModel):
    session_id: str
