"""Integration tests for the normalized FastAPI endpoints."""
from __future__ import annotations

import os
import uuid

import pytest
from starlette.testclient import TestClient

from db.store import InMemoryAgentStore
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


class FakeSessionNamer:
    calls = 0

    def __call__(self, *, agent_name, first_user_message) -> DummyPrediction:
        type(self).calls += 1
        return DummyPrediction(session_name="Pricing FAQ")


class FailingSessionNamer:
    def __call__(self, *, agent_name, first_user_message) -> DummyPrediction:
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


@pytest.fixture(autouse=True)
def reset_agent_store(monkeypatch: pytest.MonkeyPatch) -> InMemoryAgentStore:
    store = InMemoryAgentStore()
    monkeypatch.setattr(app.state, "agent_store", store, raising=False)
    monkeypatch.setattr(app.state, "compiled_program_cache", {}, raising=False)
    monkeypatch.setattr(app.state, "agent_namer_class", FakeAgentNamer, raising=False)
    monkeypatch.setattr(app.state, "session_namer_class", FakeSessionNamer, raising=False)
    monkeypatch.setattr(app.state, "autoprompter_class", FakeAutoPrompter, raising=False)
    monkeypatch.setattr(app.state, "lm", object(), raising=False)
    return store


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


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


def create_agent(client: TestClient) -> dict:
    response = client.post("/api/v1/agents", json=agent_payload())
    assert response.status_code == 200
    return response.json()


def test_health_returns_ok(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["dspy_loaded"] is True


def test_create_agent_returns_agent_and_session_ids(client: TestClient) -> None:
    body = create_agent(client)

    assert "agent_id" in body
    assert "session_id" in body
    assert body["agent_name"] == "Mission Control"
    assert str(uuid.UUID(body["agent_id"], version=4)) == body["agent_id"]
    assert str(uuid.UUID(body["session_id"], version=4)) == body["session_id"]


def test_create_agent_stores_agent_and_session(
    client: TestClient,
    reset_agent_store: InMemoryAgentStore,
) -> None:
    body = create_agent(client)
    spec = reset_agent_store.get_session(body["session_id"])

    assert spec is not None
    assert spec.agent.id == body["agent_id"]
    assert spec.agent.name == "Mission Control"
    assert spec.agent.input_fields[0].name == "question"
    assert spec.agent.output_fields[0].name == "answer"
    assert spec.messages == []


def test_create_agent_rejects_duplicate_field_names(client: TestClient) -> None:
    payload = agent_payload()
    payload["input_fields"] = [
        {"name": "question", "type": "string", "description": "The user's request"},
        {"name": "question", "type": "number", "description": "Duplicate field"},
    ]

    response = client.post("/api/v1/agents", json=payload)
    assert response.status_code == 422


def test_create_session_for_existing_agent(client: TestClient) -> None:
    created = create_agent(client)

    response = client.post(f"/api/v1/agents/{created['agent_id']}/sessions", json={})

    assert response.status_code == 200
    assert "session_id" in response.json()


def test_create_session_unknown_agent_returns_404(client: TestClient) -> None:
    response = client.post("/api/v1/agents/00000000-0000-0000-0000-000000000000/sessions", json={})

    assert response.status_code == 404
    assert response.json()["error"] == "agent not found"


def test_home_returns_agents_and_recent_sessions(
    client: TestClient,
    reset_agent_store: InMemoryAgentStore,
) -> None:
    created = create_agent(client)
    reset_agent_store.append_turn(
        created["session_id"],
        user_input={"question": "hello"},
        assistant_output={"answer": "hi"},
    )

    response = client.get("/api/v1/home")

    assert response.status_code == 200
    body = response.json()
    assert len(body["agents"]) == 1
    assert body["agents"][0]["session_count"] == 1
    assert len(body["recent_sessions"]) == 1
    assert body["recent_sessions"][0]["session_id"] == created["session_id"]


def test_get_session_detail_returns_agent_and_messages(
    client: TestClient,
    reset_agent_store: InMemoryAgentStore,
) -> None:
    created = create_agent(client)
    reset_agent_store.append_turn(
        created["session_id"],
        user_input={"question": "hello"},
        assistant_output={"answer": "hi"},
        reasoning="Because",
    )

    response = client.get(f"/api/v1/sessions/{created['session_id']}")

    assert response.status_code == 200
    body = response.json()
    assert body["session_id"] == created["session_id"]
    assert body["agent"]["id"] == created["agent_id"]
    assert len(body["messages"]) == 2
    assert body["messages"][1]["reasoning"] == "Because"


def test_chat_unknown_session_returns_404(client: TestClient) -> None:
    response = client.post(
        "/api/v1/chat",
        json={
            "session_id": "00000000-0000-0000-0000-000000000000",
            "agent_input": {"question": "hello"},
        },
    )

    assert response.status_code == 404
    assert response.json()["error"] == "session not found"


def test_chat_rejects_missing_input_keys(client: TestClient) -> None:
    created = create_agent(client)

    response = client.post(
        "/api/v1/chat",
        json={"session_id": created["session_id"], "agent_input": {}},
    )

    assert response.status_code == 422
    assert response.json()["error"] == "invalid agent input"


def test_chat_first_success_generates_session_name_once(
    client: TestClient,
    reset_agent_store: InMemoryAgentStore,
) -> None:
    FakeSessionNamer.calls = 0
    created = create_agent(client)

    first = client.post(
        "/api/v1/chat",
        json={"session_id": created["session_id"], "agent_input": {"question": "hello"}},
    )
    second = client.post(
        "/api/v1/chat",
        json={"session_id": created["session_id"], "agent_input": {"question": "hello again"}},
    )

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["session_name"] == "Pricing FAQ"
    assert "session_name" not in second.json()
    stored = reset_agent_store.get_session(created["session_id"])
    assert stored is not None
    assert stored.name == "Pricing FAQ"
    assert FakeSessionNamer.calls == 1


def test_chat_session_name_failure_does_not_fail_response(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    reset_agent_store: InMemoryAgentStore,
) -> None:
    monkeypatch.setattr(app.state, "session_namer_class", FailingSessionNamer, raising=False)
    created = create_agent(client)

    response = client.post(
        "/api/v1/chat",
        json={"session_id": created["session_id"], "agent_input": {"question": "hello"}},
    )

    assert response.status_code == 200
    assert "session_name" not in response.json()
    stored = reset_agent_store.get_session(created["session_id"])
    assert stored is not None
    assert stored.name is None


def test_optimize_agent_returns_agent_session_and_metadata(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    reset_agent_store: InMemoryAgentStore,
) -> None:
    monkeypatch.setattr(app.state, "compile_optimized_program", fake_compile_optimized_program, raising=False)

    response = client.post(
        "/api/v1/agents/optimize",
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
    session = reset_agent_store.get_session(body["session_id"])
    assert session is not None
    assert body["agent_id"] == session.agent.id
    assert body["optimization"] == {"optimizer": "MIPROv2", "example_count": 1}
    assert session.agent.optimization is not None
    assert session.agent.id in app.state.compiled_program_cache


def test_chat_uses_agent_level_compiled_program_when_present(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(app.state, "compile_optimized_program", fake_compile_optimized_program, raising=False)

    optimized = client.post(
        "/api/v1/agents/optimize",
        json={
            **agent_payload(),
            "examples": [
                {
                    "agent_input": {"question": "hello"},
                    "expected_output": {"answer": "hi"},
                }
            ],
        },
    ).json()
    second_session = client.post(f"/api/v1/agents/{optimized['agent_id']}/sessions", json={}).json()

    response = client.post(
        "/api/v1/chat",
        json={"session_id": second_session["session_id"], "agent_input": {"question": "from optimized program"}},
    )

    assert response.status_code == 200
    assert response.json()["output"] == {"answer": "Optimized: from optimized program"}


def test_chat_recompiles_optimized_program_after_cache_miss(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    compile_calls = {"count": 0}

    def counting_compile(*, input_fields, output_fields, mission, examples):
        compile_calls["count"] += 1
        return FakeCompiledProgram()

    monkeypatch.setattr(app.state, "compile_optimized_program", counting_compile, raising=False)
    optimized = client.post(
        "/api/v1/agents/optimize",
        json={
            **agent_payload(),
            "examples": [
                {
                    "agent_input": {"question": "hello"},
                    "expected_output": {"answer": "hi"},
                }
            ],
        },
    ).json()
    app.state.compiled_program_cache.clear()

    response = client.post(
        "/api/v1/chat",
        json={"session_id": optimized["session_id"], "agent_input": {"question": "compiled after restart"}},
    )

    assert response.status_code == 200
    assert response.json()["output"] == {"answer": "Optimized: compiled after restart"}
    assert compile_calls["count"] == 2


def test_chat_persists_reasoning_in_messages(
    client: TestClient,
    reset_agent_store: InMemoryAgentStore,
) -> None:
    created = create_agent(client)

    response = client.post(
        "/api/v1/chat",
        json={"session_id": created["session_id"], "agent_input": {"question": "hello"}},
    )

    assert response.status_code == 200
    stored = reset_agent_store.get_session(created["session_id"])
    assert stored is not None
    assert len(stored.messages) == 2
    assert stored.messages[1].reasoning == "Because"


@pytest.mark.skipif(
    not OPENROUTER_API_KEY or not RUN_LIVE_LM_TESTS,
    reason="RUN_LIVE_LM_TESTS=1 and OPENROUTER_API_KEY are required for live LM tests",
)
def test_chat_live_lm_returns_structured_prediction(client: TestClient) -> None:
    created = create_agent(client)

    response = client.post(
        "/api/v1/chat",
        json={"session_id": created["session_id"], "agent_input": {"question": "What is 2 + 2?"}},
    )

    assert response.status_code == 200
    body = response.json()
    assert "output" in body
    assert "answer" in body["output"]
    assert isinstance(body["output"]["answer"], str)
    assert len(body["output"]["answer"]) > 0
