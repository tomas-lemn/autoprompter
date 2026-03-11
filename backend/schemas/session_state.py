"""Internal typed models for persisted agents, sessions, and messages."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from schemas.agent_schema import AgentField
from schemas.chat import ChatScalar
from schemas.optimizer import OptimizationExample, OptimizationMetadata


class SessionMessage(BaseModel):
    id: int | None = None
    role: Literal["user", "assistant"]
    content: dict[str, ChatScalar | object]
    reasoning: str | None = None
    created_at: datetime | None = None


class AgentStateCreate(BaseModel):
    name: str | None = None
    input_fields: list[AgentField]
    output_fields: list[AgentField]
    mission: str
    optimization: OptimizationMetadata | None = None
    optimization_examples: list[OptimizationExample] = Field(default_factory=list)


class AgentState(BaseModel):
    id: str
    name: str | None = None
    input_fields: list[AgentField]
    output_fields: list[AgentField]
    mission: str
    optimization: OptimizationMetadata | None = None
    optimization_examples: list[OptimizationExample] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class SessionState(BaseModel):
    id: str
    agent_id: str
    name: str | None = None
    created_at: datetime
    updated_at: datetime
    last_message_at: datetime | None = None
    agent: AgentState
    messages: list[SessionMessage] = Field(default_factory=list)
