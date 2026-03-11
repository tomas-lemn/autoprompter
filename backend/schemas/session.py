"""Read models for session detail views."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from schemas.agent_schema import AgentField
from schemas.optimizer import OptimizationMetadata


class SessionMessageResponse(BaseModel):
    id: int | None = None
    role: str
    content: dict[str, object]
    reasoning: str | None = None
    created_at: datetime | None = None


class SessionAgentResponse(BaseModel):
    id: str
    name: str | None = None
    mission: str
    input_fields: list[AgentField] = Field(default_factory=list)
    output_fields: list[AgentField] = Field(default_factory=list)
    optimization: OptimizationMetadata | None = None


class SessionDetailResponse(BaseModel):
    session_id: str
    session_name: str | None = None
    created_at: datetime
    updated_at: datetime
    last_message_at: datetime | None = None
    agent: SessionAgentResponse
    messages: list[SessionMessageResponse] = Field(default_factory=list)


class NewSessionResponse(BaseModel):
    session_id: str
