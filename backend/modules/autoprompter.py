"""AutoPrompter DSPy module.

Notebook-sync protocol: developer copies the stable AutoPrompter class from
notebooks/autoprompter.ipynb into this file after notebook-side optimization.
This module is configuration-agnostic — no configure calls here.
LM must be configured externally via dspy.context(lm=...) before calling forward().
In FastAPI (Phase 3), LM is configured in main.py lifespan.

Usage:
    # Configure LM externally first
    with dspy.context(lm=my_lm):
        program = AutoPrompter(state_path=None)
        result = program(
            input_fields=[AgentField(name="user_query", type="string", description="The user's request")],
            output_fields=[AgentField(name="answer", type="string", description="The assistant response")],
            mission="You are a cooking assistant.",
            agent_input={"user_query": "What should I cook tonight?"},
        )
        print(result.answer)

Save/load (REQ-SYNC-002):
    program.save("autoprompter.json")   # after notebook optimization
    program = AutoPrompter(state_path="autoprompter.json")  # at startup
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

import dspy

from schemas.agent_schema import AgentField


def _build_agent_signature(
    input_fields: list[AgentField],
    output_fields: list[AgentField],
    mission: str,
) -> type:
    """Build a DSPy Signature class at runtime from structured field schemas.

    Uses the type() metaclass factory pattern because string-based Signature
    construction (dspy.Signature("a -> b")) does NOT support per-field desc=
    arguments. The desc= strings are the primary mechanism by which the LM
    understands the semantics of each field — they appear in the prompt sent
    to the language model.

    The Signature __doc__ (= mission) is used by DSPy's adapter layer as the
    task instruction. InputField/OutputField descriptions provide the per-field
    guidance that shapes the prompt sent to the language model.

    Args:
        input_fields: Structured input field schema for the agent.
        output_fields: Structured output field schema for the agent.
        mission: Task instruction for the LM (becomes the Signature docstring).

    Returns:
        A new DSPy Signature class (subclass of dspy.Signature) containing
        history plus the declared input and output fields.
    """
    type_map: dict[str, Any] = {"string": str, "number": float, "boolean": bool}
    annotations: dict[str, Any] = {"history": str}
    attrs: dict[str, Any] = {
        "__doc__": mission,
        "history": dspy.InputField(
            desc="Prior conversation turns formatted as 'User: ...\nAssistant: ...'. Empty if this is the first message."
        ),
    }

    for field in input_fields:
        annotations[field.name] = type_map[field.type]
        attrs[field.name] = dspy.InputField(desc=field.description)

    for field in output_fields:
        annotations[field.name] = type_map[field.type]
        attrs[field.name] = dspy.OutputField(desc=field.description)

    attrs["__annotations__"] = annotations
    return type(
        "AgentSignature",
        (dspy.Signature,),
        attrs,
    )


def build_agent_program(
    input_fields: list[AgentField],
    output_fields: list[AgentField],
    mission: str,
) -> dspy.Module:
    """Build the unoptimized DSPy program for a given agent spec."""
    sig = _build_agent_signature(input_fields, output_fields, mission)
    return dspy.ChainOfThought(sig)


class AutoPrompter(dspy.Module):
    """Configuration-agnostic DSPy module for spec-to-agent generation.

    Accepts structured input/output schemas plus mission on each forward() call,
    dynamically constructs a DSPy Signature at runtime, wraps it in an
    unoptimized ChainOfThought predictor, and executes a forward pass.

    No configure calls inside this module. LM must be configured externally.

    REQ-SYNC-002: Supports save/load for compiled state. Initializes fresh
    (without error) if state_path does not exist or is None.
    REQ-SYNC-003: Configuration-agnostic — zero configure calls in this file.
    """

    DEFAULT_STATE_PATH = "autoprompter.json"

    def __init__(self, state_path: str | None = DEFAULT_STATE_PATH) -> None:
        """Initialize AutoPrompter, optionally loading compiled state.

        Args:
            state_path: Path to a JSON file saved via program.save(). If None,
                        no load is attempted and the module starts fresh.
                        If the path does not exist, starts fresh without error
                        (REQ-SYNC-002 graceful fallback).
        """
        super().__init__()
        if state_path is not None and Path(state_path).exists():
            try:
                self.load(state_path)
            except Exception:
                # Fresh init if state file is corrupt, incomplete, or incompatible.
                # This is the expected path for Phase 2 (no compiled state yet).
                pass

    def forward(
        self,
        input_fields: list[AgentField],
        output_fields: list[AgentField],
        mission: str,
        agent_input: dict[str, str | float | bool],
        history: str = "",
    ) -> dspy.Prediction:
        """Execute a spec-to-agent forward pass.

        Dynamically builds a DSPy Signature from the spec strings, wraps it in
        ChainOfThought, and returns the LM prediction. The spec is passed on
        every call — no caching of the Signature or predictor at this phase
        (Phase 3 adds per-request agent reuse when needed).

        Args:
            input_fields: Structured schema describing the agent inputs.
            output_fields: Structured schema describing the desired outputs.
            mission: Task instruction for the LM. Becomes the Signature
                     docstring (used as the system/task instruction by DSPy).
            agent_input: The actual input object the agent should process.
            history: Prior conversation turns formatted as alternating
                     "User: ...\nAssistant: ..." lines. Empty string on the
                     first message.

        Returns:
            dspy.Prediction with:
              - output fields declared in output_fields
              - result.reasoning (str): ChainOfThought's internal reasoning step

        Raises:
            RuntimeError (via DSPy): if no LM is configured when forward() runs.
                Configure the LM externally before calling forward().
        """
        predictor = build_agent_program(input_fields, output_fields, mission)
        return predictor(history=history, **agent_input)
