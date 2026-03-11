"""Read models for the shared home dashboard."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from schemas.agent_schema import AgentField
from schemas.optimizer import OptimizationMetadata


class AgentSummary(BaseModel):
    id: str
    name: str | None = None
    mission: str
    input_fields: list[AgentField] = Field(default_factory=list)
    output_fields: list[AgentField] = Field(default_factory=list)
    optimization: OptimizationMetadata | None = None
    session_count: int = 0
    updated_at: datetime
    last_activity_at: datetime | None = None


class RecentSessionSummary(BaseModel):
    session_id: str
    session_name: str | None = None
    agent_id: str
    agent_name: str | None = None
    mission: str
    updated_at: datetime
    last_activity_at: datetime
    message_count: int = 0


class HomeResponse(BaseModel):
    agents: list[AgentSummary] = Field(default_factory=list)
    recent_sessions: list[RecentSessionSummary] = Field(default_factory=list)
