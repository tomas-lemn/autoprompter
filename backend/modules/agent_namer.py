"""DSPy module for generating concise agent names from missions.

This module is configuration-agnostic. The LM must be configured externally
via ``dspy.context(lm=...)`` or app-level DSPy configuration before calling it.
"""
from __future__ import annotations

import re

import dspy


class AgentNameSignature(dspy.Signature):
    """Generate a concise agent name from the mission.

    Return plain text only. Prefer 2 to 5 words in title case.
    """

    mission: str = dspy.InputField(desc="The full mission for the agent.")
    agent_name: str = dspy.OutputField(
        desc="A concise, descriptive agent name in plain text and title case."
    )


def normalize_agent_name(value: str | None) -> str | None:
    """Normalize LM output into a clean single-line name."""
    if value is None:
        return None

    cleaned = value.strip().strip("\"'`")
    cleaned = re.sub(r"\s+", " ", cleaned)
    cleaned = re.sub(r"[.?!,:;\-–—]+$", "", cleaned)
    return cleaned or None


class AgentNamer(dspy.Module):
    """Generate a short agent name from a mission using DSPy Predict."""

    def __init__(self) -> None:
        super().__init__()
        self.predictor = dspy.Predict(AgentNameSignature)

    def forward(self, mission: str) -> dspy.Prediction:
        return self.predictor(mission=mission)
