"""Tests for backend/modules/autoprompter.py."""
import inspect
import os
from pathlib import Path

import pytest

from modules.autoprompter import AutoPrompter, _build_agent_signature
from schemas.agent_schema import AgentField

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")
RUN_LIVE_LM_TESTS = os.environ.get("RUN_LIVE_LM_TESTS") == "1"


def build_schema() -> tuple[list[AgentField], list[AgentField]]:
    return (
        [
            AgentField(name="user_query", type="string", description="The user's question"),
            AgentField(name="priority", type="number", description="Urgency score"),
            AgentField(name="is_urgent", type="boolean", description="Whether the request is urgent"),
        ],
        [
            AgentField(name="answer", type="string", description="The final response"),
            AgentField(name="confidence", type="number", description="Confidence score"),
            AgentField(name="needs_followup", type="boolean", description="Whether follow-up is needed"),
        ],
    )


def test_build_agent_signature_creates_structured_fields():
    """Signature builder should include history plus declared input/output fields."""
    input_fields, output_fields = build_schema()
    signature = _build_agent_signature(input_fields, output_fields, "Test mission")

    assert signature.__annotations__["history"] is str
    assert signature.__annotations__["user_query"] is str
    assert signature.__annotations__["priority"] is float
    assert signature.__annotations__["is_urgent"] is bool
    assert signature.__annotations__["answer"] is str
    assert signature.__annotations__["confidence"] is float
    assert signature.__annotations__["needs_followup"] is bool


def test_autoprompter_initializes_without_state_file():
    """Module must initialize fresh when state_path does not exist."""
    program = AutoPrompter(state_path="/nonexistent/path/autoprompter.json")
    assert program is not None


def test_autoprompter_initializes_with_state_path_none():
    """Passing state_path=None must skip load entirely — no exception."""
    program = AutoPrompter(state_path=None)
    assert program is not None


@pytest.mark.skipif(
    not OPENROUTER_API_KEY or not RUN_LIVE_LM_TESTS,
    reason="RUN_LIVE_LM_TESTS=1 and OPENROUTER_API_KEY are required for live LM tests",
)
def test_autoprompter_save_load_roundtrip(configured_lm, tmp_path):
    """Saved state should reload and preserve structured outputs."""
    state_file = str(tmp_path / "autoprompter.json")
    input_fields = [AgentField(name="user_query", type="string", description="The user's question")]
    output_fields = [AgentField(name="answer", type="string", description="The final response")]

    program = AutoPrompter(state_path=None)
    result = program(
        input_fields=input_fields,
        output_fields=output_fields,
        mission="You are a cooking assistant. Suggest recipes for the given query.",
        agent_input={"user_query": "What should I make for dinner tonight?"},
    )
    assert isinstance(result.answer, str)
    assert len(result.answer) > 0

    program.save(state_file)
    assert Path(state_file).exists(), "save() must produce a file"

    loaded_program = AutoPrompter(state_path=state_file)
    assert loaded_program is not None


def test_autoprompter_no_configure_calls():
    """Module source must not contain dspy.configure() calls."""
    from modules import autoprompter

    source = inspect.getsource(autoprompter)
    assert "dspy.configure(" not in source, (
        "backend/modules/autoprompter.py must not call dspy.configure() — "
        "LM configuration belongs in main.py lifespan only"
    )


@pytest.mark.skipif(
    not OPENROUTER_API_KEY or not RUN_LIVE_LM_TESTS,
    reason="RUN_LIVE_LM_TESTS=1 and OPENROUTER_API_KEY are required for live LM tests",
)
def test_autoprompter_returns_nonempty_structured_output(configured_lm):
    """Forward pass should populate the declared output field."""
    program = AutoPrompter(state_path=None)
    result = program(
        input_fields=[AgentField(name="question", type="string", description="A user question")],
        output_fields=[AgentField(name="answer", type="string", description="A concise answer")],
        mission="You are a coding assistant. Answer questions accurately and concisely.",
        agent_input={"question": "What is a Python generator?"},
    )
    assert isinstance(result.answer, str), (
        f"Expected answer to be a str, got {type(result.answer)}"
    )
    assert len(result.answer) > 0, "answer must be a non-empty string"


@pytest.mark.skipif(
    not OPENROUTER_API_KEY or not RUN_LIVE_LM_TESTS,
    reason="RUN_LIVE_LM_TESTS=1 and OPENROUTER_API_KEY are required for live LM tests",
)
def test_autoprompter_result_has_reasoning(configured_lm):
    """ChainOfThought should still produce a reasoning field for structured outputs."""
    program = AutoPrompter(state_path=None)
    result = program(
        input_fields=[AgentField(name="question", type="string", description="A programming concept")],
        output_fields=[AgentField(name="answer", type="string", description="A beginner-friendly explanation")],
        mission="Explain programming concepts clearly to beginners.",
        agent_input={"question": "What is recursion?"},
    )
    assert hasattr(result, "reasoning"), (
        "ChainOfThought must produce a reasoning field in the Prediction"
    )
    assert hasattr(result, "answer"), (
        "Prediction must have an output field matching the structured schema"
    )
