"""Integration tests for Phase 3 FastAPI endpoints.

Tests use starlette.testclient.TestClient (sync) — no pytest-asyncio needed.
No live LM calls are made in this test module: tests cover request routing,
session storage, 404/422 error handling, and health check response shape.

Live LM tests (POST /chat with real AutoPrompter forward() execution) require
OPENROUTER_API_KEY and are marked with @pytest.mark.skipif.
"""
from __future__ import annotations

import os
import uuid

import pytest
from starlette.testclient import TestClient

from main import app

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")


# --------------------------------------------------------------------------- #
# Fixtures                                                                     #
# --------------------------------------------------------------------------- #

@pytest.fixture(scope="module")
def client():
    """Module-scoped TestClient — lifespan runs once for all tests in this file."""
    with TestClient(app) as c:
        yield c
        # Clear sessions after module to avoid cross-module contamination
        app.state.sessions.clear()


# --------------------------------------------------------------------------- #
# GET /health                                                                  #
# --------------------------------------------------------------------------- #

def test_health_returns_ok(client: TestClient) -> None:
    """Health endpoint returns 200 with status=ok and dspy_loaded=True."""
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["dspy_loaded"] is True


# --------------------------------------------------------------------------- #
# POST /api/v1/agent                                                           #
# --------------------------------------------------------------------------- #

def test_create_agent_returns_session_id(client: TestClient) -> None:
    """POST /agent with valid spec returns 200 and a UUID4 session_id string."""
    response = client.post(
        "/api/v1/agent",
        json={
            "input_description": "A user query about cooking",
            "output_description": "A helpful recipe suggestion",
            "mission": "You are a cooking assistant.",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert "session_id" in body
    # Validate the session_id is a valid UUID4 string
    parsed = uuid.UUID(body["session_id"], version=4)
    assert str(parsed) == body["session_id"]


def test_create_agent_stores_session(client: TestClient) -> None:
    """POST /agent stores the spec in app.state.sessions."""
    response = client.post(
        "/api/v1/agent",
        json={
            "input_description": "A code question",
            "output_description": "A code answer",
            "mission": "You are a coding assistant.",
        },
    )
    assert response.status_code == 200
    session_id = response.json()["session_id"]
    assert session_id in app.state.sessions
    spec = app.state.sessions[session_id]
    assert spec["input_description"] == "A code question"
    assert spec["output_description"] == "A code answer"
    assert spec["mission"] == "You are a coding assistant."


def test_create_agent_missing_field_returns_422(client: TestClient) -> None:
    """POST /agent with missing required field returns 422 (Pydantic auto)."""
    response = client.post(
        "/api/v1/agent",
        json={
            "input_description": "something",
            # missing output_description and mission
        },
    )
    assert response.status_code == 422


def test_create_agent_empty_body_returns_422(client: TestClient) -> None:
    """POST /agent with empty body returns 422."""
    response = client.post("/api/v1/agent", json={})
    assert response.status_code == 422


# --------------------------------------------------------------------------- #
# POST /api/v1/chat                                                            #
# --------------------------------------------------------------------------- #

def test_chat_unknown_session_returns_404(client: TestClient) -> None:
    """POST /chat with unknown session_id returns 404 with error key."""
    response = client.post(
        "/api/v1/chat",
        json={
            "session_id": "00000000-0000-0000-0000-000000000000",
            "agent_input": "hello",
        },
    )
    assert response.status_code == 404
    body = response.json()
    assert "error" in body
    assert body["error"] == "session not found"


def test_chat_missing_agent_input_returns_422(client: TestClient) -> None:
    """POST /chat with missing agent_input returns 422."""
    response = client.post(
        "/api/v1/chat",
        json={"session_id": "00000000-0000-0000-0000-000000000000"},
    )
    assert response.status_code == 422


def test_chat_missing_session_id_returns_422(client: TestClient) -> None:
    """POST /chat with missing session_id returns 422."""
    response = client.post(
        "/api/v1/chat",
        json={"agent_input": "hello"},
    )
    assert response.status_code == 422


# Wave 0: RED until 05-02 adds model field to ChatRequest
def test_chat_model_field_optional(client: TestClient) -> None:
    """POST /chat with model:null returns 404 (not 422) — model field is optional."""
    response = client.post(
        "/api/v1/chat",
        json={
            "session_id": "00000000-0000-0000-0000-000000000000",
            "agent_input": "hello",
            "model": None,
        },
    )
    assert response.status_code == 404
    body = response.json()
    assert body["error"] == "session not found"


def test_chat_with_model_field(client: TestClient) -> None:
    """POST /chat with a non-null model string returns 404 (not 422) — schema accepts model field."""
    response = client.post(
        "/api/v1/chat",
        json={
            "session_id": "00000000-0000-0000-0000-000000000000",
            "agent_input": "hello",
            "model": "openrouter/google/gemini-2.0-flash-lite:free",
        },
    )
    assert response.status_code == 404
    body = response.json()
    assert body["error"] == "session not found"


@pytest.mark.skipif(
    not OPENROUTER_API_KEY,
    reason="OPENROUTER_API_KEY not set — skipping live LM test",
)
def test_chat_live_lm_returns_prediction(client: TestClient) -> None:
    """POST /chat with valid session_id returns 200 with agent_output (live LM).

    This test requires OPENROUTER_API_KEY in environment. It creates an agent
    session then sends a chat message and verifies the prediction shape.
    """
    # Create session
    agent_resp = client.post(
        "/api/v1/agent",
        json={
            "input_description": "A simple math question",
            "output_description": "A numeric answer with brief explanation",
            "mission": "You are a math tutor.",
        },
    )
    assert agent_resp.status_code == 200
    session_id = agent_resp.json()["session_id"]

    # Chat with the session
    chat_resp = client.post(
        "/api/v1/chat",
        json={"session_id": session_id, "agent_input": "What is 2 + 2?"},
    )
    assert chat_resp.status_code == 200
    body = chat_resp.json()
    assert "agent_output" in body, f"Missing agent_output in: {body}"
    assert isinstance(body["agent_output"], str)
    assert len(body["agent_output"]) > 0
