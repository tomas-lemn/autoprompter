"""DSPy module for generating concise session names from the first user turn."""
from __future__ import annotations

import re

import dspy


class SessionNameSignature(dspy.Signature):
    """Generate a short session name from the agent name and first user message."""

    agent_name: str = dspy.InputField(desc="The existing agent name.")
    first_user_message: str = dspy.InputField(desc="The serialized first user message.")
    session_name: str = dspy.OutputField(
        desc="A concise session title in plain text. Prefer 2 to 6 words."
    )


def normalize_session_name(value: str | None) -> str | None:
    """Normalize LM output into a clean single-line session name."""
    if value is None:
        return None

    cleaned = value.strip().strip("\"'`")
    cleaned = re.sub(r"\s+", " ", cleaned)
    cleaned = re.sub(r"[.?!,:;\-–—]+$", "", cleaned)
    return cleaned or None


class SessionNamer(dspy.Module):
    """Generate a short session title using DSPy Predict."""

    def __init__(self) -> None:
        super().__init__()
        self.predictor = dspy.Predict(SessionNameSignature)

    def forward(self, agent_name: str, first_user_message: str) -> dspy.Prediction:
        return self.predictor(agent_name=agent_name, first_user_message=first_user_message)
