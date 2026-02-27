"""Pydantic schemas for prompt generation.

Phase 1 placeholder — validated against actual DSPy Signature in Phase 3.
"""
from pydantic import BaseModel


class GeneratePromptRequest(BaseModel):
    intention: str


class GeneratePromptResponse(BaseModel):
    agent_prompt: str
