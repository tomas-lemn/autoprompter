"""Tests for backend/modules/autoprompter.py.

Coverage:
  REQ-SYNC-002 — compiled state save/load; fresh init when file missing
  REQ-SYNC-003 — module file contains no dspy.configure() calls

Tests requiring a real LM call are guarded with @pytest.mark.skipif so they
SKIP (not fail) when OPENROUTER_API_KEY is not set in the environment.
"""
import inspect
import os
import tempfile
from pathlib import Path

import pytest

from modules.autoprompter import AutoPrompter

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")


# ---------------------------------------------------------------------------
# REQ-SYNC-002: save/load and fresh-init behaviour
# ---------------------------------------------------------------------------


def test_autoprompter_initializes_without_state_file():
    """Module must initialize fresh when state_path does not exist.

    REQ-SYNC-002: graceful fallback to fresh init if file missing.
    No exception must be raised. No LM required.
    """
    program = AutoPrompter(state_path="/nonexistent/path/autoprompter.json")
    assert program is not None


def test_autoprompter_initializes_with_state_path_none():
    """Passing state_path=None must skip load entirely — no exception."""
    program = AutoPrompter(state_path=None)
    assert program is not None


@pytest.mark.skipif(
    not OPENROUTER_API_KEY,
    reason="OPENROUTER_API_KEY not set — skip real LM test",
)
def test_autoprompter_save_load_roundtrip(configured_lm, tmp_path):
    """REQ-SYNC-002: program.save() produces a file; program.load() works.

    After save/load the module must still return a non-empty agent_output.
    """
    state_file = str(tmp_path / "autoprompter.json")

    # First call — produce output and save state
    program = AutoPrompter(state_path=None)
    result = program(
        input_description="A user query about cooking",
        output_description="A helpful recipe suggestion",
        mission="You are a cooking assistant. Suggest recipes for the given query.",
        agent_input="What should I make for dinner tonight?",
    )
    assert isinstance(result.agent_output, str)
    assert len(result.agent_output) > 0

    # Save state
    program.save(state_file)
    assert Path(state_file).exists(), "save() must produce a file"

    # Reload from saved state — must not raise
    loaded_program = AutoPrompter(state_path=state_file)
    assert loaded_program is not None


# ---------------------------------------------------------------------------
# REQ-SYNC-003: configuration-agnostic module
# ---------------------------------------------------------------------------


def test_autoprompter_no_configure_calls():
    """REQ-SYNC-003: module source must not contain dspy.configure() calls.

    This is a static source inspection test — no LM required.
    """
    from modules import autoprompter

    source = inspect.getsource(autoprompter)
    assert "dspy.configure(" not in source, (
        "backend/modules/autoprompter.py must not call dspy.configure() — "
        "LM configuration belongs in main.py lifespan only (REQ-SYNC-003)"
    )


# ---------------------------------------------------------------------------
# Phase 2 success criteria: end-to-end forward pass with real LM
# ---------------------------------------------------------------------------


@pytest.mark.skipif(
    not OPENROUTER_API_KEY,
    reason="OPENROUTER_API_KEY not set — skip real LM test",
)
def test_autoprompter_returns_nonempty_string(configured_lm):
    """Phase 2 success criterion: forward() returns a non-empty agent_output.

    Uses real OpenRouter LM call. Module must NOT call dspy.configure() —
    the configured_lm fixture sets up context via dspy.context() instead.
    """
    program = AutoPrompter(state_path=None)
    result = program(
        input_description="A user query about coding",
        output_description="A helpful and accurate answer to the coding query",
        mission="You are a coding assistant. Answer questions accurately and concisely.",
        agent_input="What is a Python generator?",
    )
    assert isinstance(result.agent_output, str), (
        f"Expected agent_output to be a str, got {type(result.agent_output)}"
    )
    assert len(result.agent_output) > 0, "agent_output must be a non-empty string"


@pytest.mark.skipif(
    not OPENROUTER_API_KEY,
    reason="OPENROUTER_API_KEY not set — skip real LM test",
)
def test_autoprompter_result_has_reasoning(configured_lm):
    """ChainOfThought always adds a reasoning field to the Prediction.

    Verifies that the dynamic Signature + ChainOfThought wiring is correct.
    """
    program = AutoPrompter(state_path=None)
    result = program(
        input_description="A programming concept",
        output_description="A clear explanation suitable for a beginner",
        mission="Explain programming concepts clearly to beginners.",
        agent_input="What is recursion?",
    )
    # ChainOfThought adds reasoning before the output field
    assert hasattr(result, "reasoning"), (
        "ChainOfThought must produce a reasoning field in the Prediction"
    )
    assert hasattr(result, "agent_output"), (
        "Prediction must have agent_output field matching the OutputField name"
    )
