"""Pydantic schemas for the optimizer endpoint."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from schemas.agent import CreateAgentRequest
from schemas.chat import ChatScalar


class OptimizationExample(BaseModel):
    agent_input: dict[str, ChatScalar]
    expected_output: dict[str, ChatScalar]


class OptimizationMetadata(BaseModel):
    optimizer: Literal["MIPROv2"] = "MIPROv2"
    example_count: int = Field(ge=1)


class OptimizeAgentRequest(CreateAgentRequest):
    examples: list[OptimizationExample] = Field(min_length=1)


class OptimizeAgentResponse(BaseModel):
    agent_id: str
    agent_name: str | None = None
    session_id: str
    optimization: OptimizationMetadata
