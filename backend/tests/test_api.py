"""Integration tests for the structured agent FastAPI endpoints."""
from __future__ import annotations

import os
import uuid

import pytest
from starlette.testclient import TestClient

from main import app

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")
RUN_LIVE_LM_TESTS = os.environ.get("RUN_LIVE_LM_TESTS") == "1"


class DummyPrediction:
    def __init__(self, **values) -> None:
        self._values = values
        for key, value in values.items():
            setattr(self, key, value)

    def toDict(self) -> dict:
        return dict(self._values)


class FakeAutoPrompter:
    def __init__(self, state_path=None) -> None:
        self.state_path = state_path

    def __call__(
        self,
        *,
        input_fields,
        output_fields,
        mission,
        agent_input,
        history="",
    ) -> DummyPrediction:
        return DummyPrediction(answer="Structured answer", reasoning="Because")


class FakeAgentNamer:
    calls = 0

    def __call__(self, *, mission) -> DummyPrediction:
        type(self).calls += 1
        return DummyPrediction(agent_name="Mission Control")


class FailingAgentNamer:
    def __call__(self, *, mission) -> DummyPrediction:
        raise RuntimeError("naming failed")


class FakeCompiledProgram:
    def __call__(self, *, history="", **agent_input) -> DummyPrediction:
        return DummyPrediction(answer=f"Optimized: {agent_input['question']}", reasoning="Optimized reasoning")


def fake_compile_optimized_program(*, input_fields, output_fields, mission, examples):
    assert mission
    assert input_fields
    assert output_fields
    assert examples
    return FakeCompiledProgram()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
        app.state.sessions.clear()


def agent_payload() -> dict:
    return {
        "input_fields": [
            {"name": "question", "type": "string", "description": "The user's request"},
        ],
        "output_fields": [
            {"name": "answer", "type": "string", "description": "The final response"},
        ],
        "mission": "You are a concise assistant.",
    }


def test_health_returns_ok(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["dspy_loaded"] is True


def test_create_agent_returns_session_id(client: TestClient) -> None:
    response = client.post("/api/v1/agent", json=agent_payload())
    assert response.status_code == 200
    body = response.json()
    assert "session_id" in body
    parsed = uuid.UUID(body["session_id"], version=4)
    assert str(parsed) == body["session_id"]


def test_create_agent_stores_session(client: TestClient) -> None:
    response = client.post("/api/v1/agent", json=agent_payload())
    assert response.status_code == 200
    session_id = response.json()["session_id"]
    assert session_id in app.state.sessions
    spec = app.state.sessions[session_id]
    assert spec["input_fields"][0]["name"] == "question"
    assert spec["output_fields"][0]["name"] == "answer"
    assert spec["mission"] == "You are a concise assistant."
    assert spec["agent_name"] is None
    assert spec["compiled_program"] is None
    assert spec["optimization"] is None


def test_create_agent_rejects_duplicate_field_names(client: TestClient) -> None:
    payload = agent_payload()
    payload["input_fields"] = [
        {"name": "question", "type": "string", "description": "The user's request"},
        {"name": "question", "type": "number", "description": "Duplicate field"},
    ]
    response = client.post("/api/v1/agent", json=payload)
    assert response.status_code == 422


def test_create_agent_missing_field_returns_422(client: TestClient) -> None:
    response = client.post(
        "/api/v1/agent",
        json={
            "input_fields": [{"name": "question", "type": "string", "description": "something"}],
        },
    )
    assert response.status_code == 422


def test_create_agent_empty_body_returns_422(client: TestClient) -> None:
    response = client.post("/api/v1/agent", json={})
    assert response.status_code == 422


def test_chat_unknown_session_returns_404(client: TestClient) -> None:
    response = client.post(
        "/api/v1/chat",
        json={
            "session_id": "00000000-0000-0000-0000-000000000000",
            "agent_input": {"question": "hello"},
        },
    )
    assert response.status_code == 404
    body = response.json()
    assert "error" in body
    assert body["error"] == "session not found"


def test_chat_missing_agent_input_returns_422(client: TestClient) -> None:
    response = client.post(
        "/api/v1/chat",
        json={"session_id": "00000000-0000-0000-0000-000000000000"},
    )
    assert response.status_code == 422


def test_chat_missing_session_id_returns_422(client: TestClient) -> None:
    response = client.post(
        "/api/v1/chat",
        json={"agent_input": {"question": "hello"}},
    )
    assert response.status_code == 422


def test_chat_rejects_missing_input_keys(client: TestClient) -> None:
    agent_resp = client.post("/api/v1/agent", json=agent_payload())
    session_id = agent_resp.json()["session_id"]

    response = client.post(
        "/api/v1/chat",
        json={"session_id": session_id, "agent_input": {}},
    )
    assert response.status_code == 422
    body = response.json()
    assert body["error"] == "invalid agent input"


def test_chat_first_success_generates_and_returns_agent_name(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeAgentNamer.calls = 0
    monkeypatch.setattr(app.state, "autoprompter_class", FakeAutoPrompter, raising=False)
    monkeypatch.setattr(app.state, "agent_namer_class", FakeAgentNamer, raising=False)
    monkeypatch.setattr(app.state, "lm", object(), raising=False)

    agent_resp = client.post("/api/v1/agent", json=agent_payload())
    session_id = agent_resp.json()["session_id"]

    response = client.post(
        "/api/v1/chat",
        json={"session_id": session_id, "agent_input": {"question": "hello"}},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["output"] == {"answer": "Structured answer"}
    assert body["reasoning"] == "Because"
    assert body["agent_name"] == "Mission Control"
    assert app.state.sessions[session_id]["agent_name"] == "Mission Control"
    assert FakeAgentNamer.calls == 1


def test_chat_reuses_stored_agent_name_without_regeneration(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeAgentNamer.calls = 0
    monkeypatch.setattr(app.state, "autoprompter_class", FakeAutoPrompter, raising=False)
    monkeypatch.setattr(app.state, "agent_namer_class", FakeAgentNamer, raising=False)
    monkeypatch.setattr(app.state, "lm", object(), raising=False)

    agent_resp = client.post("/api/v1/agent", json=agent_payload())
    session_id = agent_resp.json()["session_id"]

    first = client.post(
        "/api/v1/chat",
        json={"session_id": session_id, "agent_input": {"question": "hello"}},
    )
    second = client.post(
        "/api/v1/chat",
        json={"session_id": session_id, "agent_input": {"question": "hello again"}},
    )

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["agent_name"] == "Mission Control"
    assert second.json()["agent_name"] == "Mission Control"
    assert FakeAgentNamer.calls == 1


def test_chat_name_generation_failure_does_not_fail_response(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(app.state, "autoprompter_class", FakeAutoPrompter, raising=False)
    monkeypatch.setattr(app.state, "agent_namer_class", FailingAgentNamer, raising=False)
    monkeypatch.setattr(app.state, "lm", object(), raising=False)

    agent_resp = client.post("/api/v1/agent", json=agent_payload())
    session_id = agent_resp.json()["session_id"]

    response = client.post(
        "/api/v1/chat",
        json={"session_id": session_id, "agent_input": {"question": "hello"}},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["output"] == {"answer": "Structured answer"}
    assert "agent_name" not in body
    assert app.state.sessions[session_id]["agent_name"] is None


def test_chat_model_field_optional(client: TestClient) -> None:
    response = client.post(
        "/api/v1/chat",
        json={
            "session_id": "00000000-0000-0000-0000-000000000000",
            "agent_input": {"question": "hello"},
            "model": None,
        },
    )
    assert response.status_code == 404
    body = response.json()
    assert body["error"] == "session not found"


def test_optimize_agent_returns_session_and_metadata(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(app.state, "compile_optimized_program", fake_compile_optimized_program, raising=False)

    response = client.post(
        "/api/v1/agent/optimize",
        json={
            **agent_payload(),
            "examples": [
                {
                    "agent_input": {"question": "hello"},
                    "expected_output": {"answer": "hi"},
                }
            ],
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert "session_id" in body
    assert body["optimization"] == {"optimizer": "MIPROv2", "example_count": 1}
    session = app.state.sessions[body["session_id"]]
    assert session["optimization"] == {"optimizer": "MIPROv2", "example_count": 1}
    assert session["compiled_program"] is not None


def test_optimize_agent_rejects_schema_key_mismatch(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(app.state, "compile_optimized_program", fake_compile_optimized_program, raising=False)

    response = client.post(
        "/api/v1/agent/optimize",
        json={
            **agent_payload(),
            "examples": [
                {
                    "agent_input": {"wrong": "hello"},
                    "expected_output": {"answer": "hi"},
                }
            ],
        },
    )

    assert response.status_code == 422
    body = response.json()
    assert body["error"] == "invalid optimization examples"


def test_optimize_agent_requires_examples(client: TestClient) -> None:
    response = client.post(
        "/api/v1/agent/optimize",
        json={
            **agent_payload(),
            "examples": [],
        },
    )
    assert response.status_code == 422


def test_chat_uses_compiled_program_when_present(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(app.state, "autoprompter_class", FakeAutoPrompter, raising=False)
    monkeypatch.setattr(app.state, "agent_namer_class", FakeAgentNamer, raising=False)
    monkeypatch.setattr(app.state, "compile_optimized_program", fake_compile_optimized_program, raising=False)
    monkeypatch.setattr(app.state, "lm", object(), raising=False)

    optimized = client.post(
        "/api/v1/agent/optimize",
        json={
            **agent_payload(),
            "examples": [
                {
                    "agent_input": {"question": "hello"},
                    "expected_output": {"answer": "hi"},
                }
            ],
        },
    )
    session_id = optimized.json()["session_id"]

    response = client.post(
        "/api/v1/chat",
        json={"session_id": session_id, "agent_input": {"question": "from optimized program"}},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["output"] == {"answer": "Optimized: from optimized program"}
    assert body["reasoning"] == "Optimized reasoning"


def test_chat_with_model_field(client: TestClient) -> None:
    response = client.post(
        "/api/v1/chat",
        json={
            "session_id": "00000000-0000-0000-0000-000000000000",
            "agent_input": {"question": "hello"},
            "model": "openrouter/google/gemini-2.0-flash-lite:free",
        },
    )
    assert response.status_code == 404
    body = response.json()
    assert body["error"] == "session not found"


@pytest.mark.skipif(
    not OPENROUTER_API_KEY or not RUN_LIVE_LM_TESTS,
    reason="RUN_LIVE_LM_TESTS=1 and OPENROUTER_API_KEY are required for live LM tests",
)
def test_chat_live_lm_returns_structured_prediction(client: TestClient) -> None:
    agent_resp = client.post("/api/v1/agent", json=agent_payload())
    assert agent_resp.status_code == 200
    session_id = agent_resp.json()["session_id"]

    chat_resp = client.post(
        "/api/v1/chat",
        json={"session_id": session_id, "agent_input": {"question": "What is 2 + 2?"}},
    )
    assert chat_resp.status_code == 200
    body = chat_resp.json()
    assert "output" in body, f"Missing output in: {body}"
    assert "answer" in body["output"], f"Missing answer in: {body}"
    assert isinstance(body["output"]["answer"], str)
    assert len(body["output"]["answer"]) > 0
