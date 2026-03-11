"""Focused PostgreSQL integration tests for the normalized store."""
from __future__ import annotations

import os
from pathlib import Path

import pytest

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

pytestmark = pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL is required for PostgreSQL integration tests",
)


@pytest.fixture(scope="module")
def pg_store():
    pytest.importorskip("psycopg")

    from alembic import command
    from alembic.config import Config
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    from db.store import SQLAlchemyAgentStore

    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", TEST_DATABASE_URL)
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    session_factory = sessionmaker(engine, expire_on_commit=False)
    store = SQLAlchemyAgentStore(session_factory)
    yield store, engine
    engine.dispose()


@pytest.fixture(autouse=True)
def clear_tables(pg_store):
    _, engine = pg_store
    from sqlalchemy import text

    with engine.begin() as connection:
        connection.execute(text("DELETE FROM session_messages"))
        connection.execute(text("DELETE FROM agent_sessions"))
        connection.execute(text("DELETE FROM agents"))


def test_postgres_store_round_trip(pg_store) -> None:
    from schemas.agent_schema import AgentField
    from schemas.session_state import AgentStateCreate

    store, _ = pg_store
    created = store.create_agent(
        AgentStateCreate(
            name="Mission Control",
            input_fields=[AgentField(name="question", type="string", description="User question")],
            output_fields=[AgentField(name="answer", type="string", description="Agent answer")],
            mission="You are concise.",
        )
    )

    fetched = store.get_session(created.id)

    assert fetched is not None
    assert fetched.id == created.id
    assert fetched.agent.name == "Mission Control"
    assert fetched.agent.mission == "You are concise."
    assert fetched.messages == []


def test_postgres_store_updates_messages_and_lists_home(pg_store) -> None:
    from schemas.agent_schema import AgentField
    from schemas.session_state import AgentStateCreate

    store, engine = pg_store
    created = store.create_agent(
        AgentStateCreate(
            name="Mission Control",
            input_fields=[AgentField(name="question", type="string", description="User question")],
            output_fields=[AgentField(name="answer", type="string", description="Agent answer")],
            mission="You are concise.",
        )
    )

    second_session = store.create_session(created.agent.id)
    store.append_turn(
        created.id,
        user_input={"question": "hello"},
        assistant_output={"answer": "hi"},
        reasoning="Because",
    )
    store.set_session_name(created.id, "Greeting")

    from db.store import SQLAlchemyAgentStore
    from sqlalchemy.orm import sessionmaker

    fresh_store = SQLAlchemyAgentStore(sessionmaker(engine, expire_on_commit=False))
    fetched = fresh_store.get_session(created.id)
    home = fresh_store.list_home()

    assert second_session is not None
    assert fetched is not None
    assert fetched.name == "Greeting"
    assert len(fetched.messages) == 2
    assert fetched.messages[1].content == {"answer": "hi"}
    assert fetched.messages[1].reasoning == "Because"
    assert len(home.agents) == 1
    assert home.agents[0].session_count == 2
    assert home.recent_sessions[0].session_id == created.id
