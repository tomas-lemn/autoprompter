"""pytest configuration for AutoPrompter backend tests.

Provides two fixtures:
  - configured_lm: Scopes an OpenRouter LM to each unit test via dspy.context().
    Used by test_autoprompter.py for direct AutoPrompter tests.
  - test_client: Module-scoped sync TestClient with lifespan running.
    Used by test_api.py for integration tests.
"""
from __future__ import annotations

import os

import dspy
import pytest
from starlette.testclient import TestClient

os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")

from main import app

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


@pytest.fixture(scope="module")
def test_client():
    """Module-scoped sync TestClient with lifespan running.

    The `with TestClient(app)` block triggers the FastAPI lifespan context manager:
    dspy.configure() runs, persistence resources are initialized, and all tests
    in the module share this client.
    """
    with TestClient(app) as client:
        yield client
