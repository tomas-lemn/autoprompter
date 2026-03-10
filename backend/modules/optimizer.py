"""DSPy optimizer helpers for session-bound agent compilation."""
from __future__ import annotations

from collections.abc import Callable
from typing import Any

import dspy
from dspy.teleprompt import MIPROv2

from modules.autoprompter import build_agent_program
from schemas.agent_schema import AgentField
from schemas.optimizer import OptimizationExample

NUMBER_TOLERANCE = 1e-6


def _coerce_expected_value(value: Any, field_type: str) -> str | float | bool | None:
    if field_type == "string":
        if isinstance(value, str):
            return value.strip()
        return str(value).strip()

    if field_type == "number":
        try:
            return float(value)
        except (TypeError, ValueError):
            return None

    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered == "true":
            return True
        if lowered == "false":
            return False
        return None
    return bool(value)


def _compare_field_value(expected: Any, actual: Any, field_type: str) -> bool:
    expected_value = _coerce_expected_value(expected, field_type)
    actual_value = _coerce_expected_value(actual, field_type)
    if expected_value is None or actual_value is None:
        return False

    if field_type == "number":
        return abs(expected_value - actual_value) <= NUMBER_TOLERANCE

    return expected_value == actual_value


def validate_examples_against_schema(
    examples: list[OptimizationExample],
    input_fields: list[AgentField],
    output_fields: list[AgentField],
) -> None:
    """Ensure optimizer examples match the declared schema exactly."""
    input_keys = {field.name for field in input_fields}
    output_keys = {field.name for field in output_fields}

    for index, example in enumerate(examples, start=1):
        if set(example.agent_input) != input_keys:
            raise ValueError(
                f"Example {index} agent_input keys must exactly match the configured input schema"
            )
        if set(example.expected_output) != output_keys:
            raise ValueError(
                f"Example {index} expected_output keys must exactly match the configured output schema"
            )


def build_trainset(
    examples: list[OptimizationExample],
    input_fields: list[AgentField],
) -> list[dspy.Example]:
    """Convert optimization examples into DSPy trainset examples."""
    input_keys = [field.name for field in input_fields]
    trainset: list[dspy.Example] = []
    for example in examples:
        trainset.append(
            dspy.Example(
                history="",
                **example.agent_input,
                **example.expected_output,
            ).with_inputs("history", *input_keys)
        )
    return trainset


def build_schema_metric(output_fields: list[AgentField]) -> Callable[[Any, Any, Any], float]:
    """Create a simple field-wise exact-match metric for compiled programs."""

    def metric(example: Any, prediction: Any, trace: Any = None) -> float:
        del trace
        matches = 0
        for field in output_fields:
            expected = getattr(example, field.name, None)
            actual = getattr(prediction, field.name, None)
            if _compare_field_value(expected, actual, field.type):
                matches += 1

        return matches / len(output_fields)

    return metric


def compile_optimized_program(
    *,
    input_fields: list[AgentField],
    output_fields: list[AgentField],
    mission: str,
    examples: list[OptimizationExample],
) -> dspy.Module:
    """Compile a session-bound DSPy program with MIPROv2."""
    validate_examples_against_schema(examples, input_fields, output_fields)

    trainset = build_trainset(examples, input_fields)
    student = build_agent_program(input_fields, output_fields, mission)
    optimizer = MIPROv2(
        metric=build_schema_metric(output_fields),
        auto="light",
        num_threads=1,
        max_bootstrapped_demos=min(4, len(trainset)),
        max_labeled_demos=min(4, len(trainset)),
        track_stats=False,
        verbose=False,
    )

    return optimizer.compile(
        student,
        trainset=trainset,
        valset=trainset if len(trainset) == 1 else None,
        minibatch=False,
    )
