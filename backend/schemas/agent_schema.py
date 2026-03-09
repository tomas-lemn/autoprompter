"""Shared agent schema models for structured input and output fields."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator


AgentFieldType = Literal["string", "number", "boolean"]


class AgentField(BaseModel):
    name: str = Field(min_length=1)
    type: AgentFieldType
    description: str = Field(min_length=1)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped.isidentifier():
            raise ValueError("Field name must be a valid identifier")
        return stripped

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field description is required")
        return stripped


def validate_unique_field_names(fields: list[AgentField], label: str) -> list[AgentField]:
    """Ensure field names are unique within a schema."""
    names = [field.name for field in fields]
    if len(names) != len(set(names)):
        raise ValueError(f"{label} field names must be unique")
    return fields
