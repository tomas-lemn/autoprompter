"""pytest configuration for AutoPrompter backend tests.

Provides the configured_lm fixture that scopes an OpenRouter LM to each test
via dspy.context() — thread-safe, no global state mutation.
"""
import os

import dspy
import pytest

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")


@pytest.fixture
def configured_lm():
    """Configure OpenRouter LM scoped to this test via dspy.context().

    Yields the dspy.LM instance while the context is active.
    Tests that use this fixture must be decorated with @pytest.mark.skipif
    if OPENROUTER_API_KEY is not set — do not guard inside this fixture.

    Uses cache=False to ensure real LM calls are made (avoids stale cached
    results masking code changes).
    """
    _lm = dspy.LM(
        "openrouter/google/gemma-3n-e4b-it:free",
        api_key=OPENROUTER_API_KEY,
        api_base="https://openrouter.ai/api/v1",
        cache=False,
    )
    with dspy.context(lm=_lm):
        yield _lm
