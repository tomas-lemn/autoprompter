"""Pydantic schemas for the /api/v1/agents create endpoint."""
from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from schemas.agent_schema import AgentField, validate_unique_field_names


class CreateAgentRequest(BaseModel):
    input_fields: list[AgentField] = Field(min_length=1)
    output_fields: list[AgentField] = Field(min_length=1)
    mission: str = Field(min_length=1)

    @field_validator("input_fields")
    @classmethod
    def validate_input_fields(cls, fields: list[AgentField]) -> list[AgentField]:
        return validate_unique_field_names(fields, "Input")

    @field_validator("output_fields")
    @classmethod
    def validate_output_fields(cls, fields: list[AgentField]) -> list[AgentField]:
        return validate_unique_field_names(fields, "Output")

    @field_validator("mission")
    @classmethod
    def validate_mission(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Mission is required")
        return stripped


class CreateAgentResponse(BaseModel):
    agent_id: str
    agent_name: str | None = None
    session_id: str
