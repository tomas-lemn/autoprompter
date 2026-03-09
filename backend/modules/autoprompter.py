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
            input_description="A user query about cooking",
            output_description="A helpful recipe suggestion",
            mission="You are a cooking assistant.",
            agent_input="What should I cook tonight?",
        )
        print(result.agent_output)

Save/load (REQ-SYNC-002):
    program.save("autoprompter.json")   # after notebook optimization
    program = AutoPrompter(state_path="autoprompter.json")  # at startup
"""
from __future__ import annotations

from pathlib import Path

import dspy


def _build_agent_signature(
    input_description: str,
    output_description: str,
    mission: str,
) -> type:
    """Build a DSPy Signature class at runtime from spec strings.

    Uses the type() metaclass factory pattern because string-based Signature
    construction (dspy.Signature("a -> b")) does NOT support per-field desc=
    arguments. The desc= strings are the primary mechanism by which the LM
    understands the semantics of each field — they appear in the prompt sent
    to the language model.

    The Signature __doc__ (= mission) is used by DSPy's adapter layer as the
    task instruction. InputField(desc=input_description) and
    OutputField(desc=output_description) provide per-field guidance to the LM.

    Args:
        input_description: Human-readable description of what agent_input contains.
        output_description: Human-readable description of what agent_output should be.
        mission: Task instruction for the LM (becomes the Signature docstring).

    Returns:
        A new DSPy Signature class (subclass of dspy.Signature) with two fields:
        agent_input (InputField) and agent_output (OutputField).
    """
    return type(
        "AgentSignature",
        (dspy.Signature,),
        {
            "__annotations__": {"history": str, "agent_input": str, "agent_output": str},
            "__doc__": mission,
            "history": dspy.InputField(
                desc="Prior conversation turns formatted as 'User: ...\nAssistant: ...'. Empty if this is the first message."
            ),
            "agent_input": dspy.InputField(desc=input_description),
            "agent_output": dspy.OutputField(desc=output_description),
        },
    )


class AutoPrompter(dspy.Module):
    """Configuration-agnostic DSPy module for spec-to-agent generation.

    Accepts a three-field spec (input_description, output_description, mission)
    on each forward() call and dynamically constructs a DSPy Signature at runtime,
    wraps it in an unoptimized ChainOfThought predictor, and executes a forward pass.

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
        input_description: str,
        output_description: str,
        mission: str,
        agent_input: str,
        history: str = "",
    ) -> dspy.Prediction:
        """Execute a spec-to-agent forward pass.

        Dynamically builds a DSPy Signature from the spec strings, wraps it in
        ChainOfThought, and returns the LM prediction. The spec is passed on
        every call — no caching of the Signature or predictor at this phase
        (Phase 3 adds per-request agent reuse when needed).

        Args:
            input_description: Description of what agent_input contains.
                               Sent to the LM as the InputField desc.
            output_description: Description of the desired agent_output.
                               Sent to the LM as the OutputField desc.
            mission: Task instruction for the LM. Becomes the Signature
                     docstring (used as the system/task instruction by DSPy).
            agent_input: The actual input value the agent should process.
            history: Prior conversation turns formatted as alternating
                     "User: ...\nAssistant: ..." lines. Empty string on the
                     first message.

        Returns:
            dspy.Prediction with:
              - result.agent_output (str): the generated agent response
              - result.reasoning (str): ChainOfThought's internal reasoning step

        Raises:
            RuntimeError (via DSPy): if no LM is configured when forward() runs.
                Configure the LM externally before calling forward().
        """
        sig = _build_agent_signature(input_description, output_description, mission)
        predictor = dspy.ChainOfThought(sig)
        return predictor(agent_input=agent_input, history=history)
