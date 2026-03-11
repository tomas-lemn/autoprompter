"""Fast unit tests for the normalized agent store contract."""
from __future__ import annotations

from db.store import InMemoryAgentStore
from schemas.agent_schema import AgentField
from schemas.optimizer import OptimizationExample, OptimizationMetadata
from schemas.session_state import AgentStateCreate


def create_agent_payload() -> AgentStateCreate:
    return AgentStateCreate(
        name="Mission Control",
        input_fields=[AgentField(name="question", type="string", description="User question")],
        output_fields=[AgentField(name="answer", type="string", description="Agent answer")],
        mission="You are concise.",
        optimization=OptimizationMetadata(example_count=1),
        optimization_examples=[
            OptimizationExample(
                agent_input={"question": "hello"},
                expected_output={"answer": "hi"},
            )
        ],
    )


def test_in_memory_store_create_agent_and_fetch_session() -> None:
    ids = iter(["agent-1", "session-1"])
    store = InMemoryAgentStore(id_factory=lambda: next(ids))

    created = store.create_agent(create_agent_payload())
    fetched = store.get_session("session-1")

    assert created.agent.id == "agent-1"
    assert created.id == "session-1"
    assert fetched is not None
    assert fetched.agent.name == "Mission Control"
    assert fetched.agent.optimization is not None
    assert fetched.agent.optimization.example_count == 1
    assert len(fetched.agent.optimization_examples) == 1


def test_in_memory_store_create_session_append_turn_and_name_entities() -> None:
    ids = iter(["agent-1", "session-1", "session-2"])
    store = InMemoryAgentStore(id_factory=lambda: next(ids))
    created = store.create_agent(create_agent_payload())

    next_session = store.create_session(created.agent.id)
    updated = store.append_turn(
        created.id,
        user_input={"question": "hello"},
        assistant_output={"answer": "hi"},
        reasoning="Because",
    )
    renamed_agent = store.set_agent_name(created.agent.id, "Support Copilot")
    renamed_session = store.set_session_name(created.id, "Launch FAQ")

    assert next_session is not None
    assert next_session.id == "session-2"
    assert updated is not None
    assert len(updated.messages) == 2
    assert updated.messages[1].reasoning == "Because"
    assert renamed_agent is not None
    assert renamed_agent.name == "Support Copilot"
    assert renamed_session is not None
    assert renamed_session.name == "Launch FAQ"


def test_in_memory_store_lists_home_data() -> None:
    ids = iter(["agent-1", "session-1", "session-2"])
    store = InMemoryAgentStore(id_factory=lambda: next(ids))
    created = store.create_agent(create_agent_payload())
    store.create_session(created.agent.id)
    store.append_turn(
        created.id,
        user_input={"question": "hello"},
        assistant_output={"answer": "hi"},
    )

    home = store.list_home()

    assert len(home.agents) == 1
    assert home.agents[0].session_count == 2
    assert len(home.recent_sessions) == 2
    assert home.recent_sessions[0].session_id == created.id
