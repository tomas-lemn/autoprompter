"""Persistence boundary for agents, sessions, and conversation history."""
from __future__ import annotations

import uuid
from collections.abc import Callable
from datetime import datetime, timezone
from typing import Protocol

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, sessionmaker

from db.models import AgentRecord, AgentSessionRecord, SessionMessageRecord
from schemas.agent_schema import AgentField
from schemas.chat import ChatScalar
from schemas.home import AgentSummary, HomeResponse, RecentSessionSummary
from schemas.optimizer import OptimizationExample, OptimizationMetadata
from schemas.session_state import AgentState, AgentStateCreate, SessionMessage, SessionState


class AgentStore(Protocol):
    """Storage interface for agents, sessions, and dashboard reads."""

    def create_agent(self, agent: AgentStateCreate) -> SessionState:
        """Persist a new agent and its first empty session."""

    def create_session(self, agent_id: str) -> SessionState | None:
        """Create a new empty session for an existing agent."""

    def get_session(self, session_id: str) -> SessionState | None:
        """Load a persisted session and its ordered messages."""

    def append_turn(
        self,
        session_id: str,
        *,
        user_input: dict[str, ChatScalar | object],
        assistant_output: dict[str, object],
        reasoning: str | None = None,
    ) -> SessionState | None:
        """Append a persisted user/assistant exchange."""

    def set_agent_name(self, agent_id: str, agent_name: str) -> AgentState | None:
        """Persist a generated agent name."""

    def set_session_name(self, session_id: str, session_name: str) -> SessionState | None:
        """Persist a generated session title."""

    def list_home(self, *, recent_limit: int = 12) -> HomeResponse:
        """Return home dashboard agents and recent sessions."""


class SQLAlchemyAgentStore:
    """SQLAlchemy-backed implementation of the normalized persistence boundary."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def create_agent(self, agent: AgentStateCreate) -> SessionState:
        agent_id = str(uuid.uuid4())
        session_id = str(uuid.uuid4())
        agent_record = AgentRecord(
            id=agent_id,
            name=agent.name,
            mission=agent.mission,
            input_fields=[field.model_dump() for field in agent.input_fields],
            output_fields=[field.model_dump() for field in agent.output_fields],
            optimization=agent.optimization.model_dump() if agent.optimization else None,
            optimization_examples=[example.model_dump() for example in agent.optimization_examples],
        )
        session_record = AgentSessionRecord(id=session_id, agent_id=agent_id)

        with self._session_factory() as db:
            db.add(agent_record)
            db.add(session_record)
            db.commit()
            return self._load_session_state(db, session_id)

    def create_session(self, agent_id: str) -> SessionState | None:
        session_record = AgentSessionRecord(id=str(uuid.uuid4()), agent_id=agent_id)
        with self._session_factory() as db:
            if db.get(AgentRecord, agent_id) is None:
                return None
            db.add(session_record)
            db.commit()
            return self._load_session_state(db, session_record.id)

    def get_session(self, session_id: str) -> SessionState | None:
        with self._session_factory() as db:
            return self._load_session_state(db, session_id)

    def append_turn(
        self,
        session_id: str,
        *,
        user_input: dict[str, ChatScalar | object],
        assistant_output: dict[str, object],
        reasoning: str | None = None,
    ) -> SessionState | None:
        with self._session_factory() as db:
            session_record = db.get(AgentSessionRecord, session_id)
            if session_record is None:
                return None

            now = _utc_now()
            db.add(
                SessionMessageRecord(
                    session_id=session_id,
                    role="user",
                    content=user_input,
                    reasoning=None,
                    created_at=now,
                )
            )
            db.add(
                SessionMessageRecord(
                    session_id=session_id,
                    role="assistant",
                    content=assistant_output,
                    reasoning=reasoning,
                    created_at=now,
                )
            )
            session_record.last_message_at = now
            session_record.updated_at = now
            db.commit()
            return self._load_session_state(db, session_id)

    def set_agent_name(self, agent_id: str, agent_name: str) -> AgentState | None:
        with self._session_factory() as db:
            record = db.get(AgentRecord, agent_id)
            if record is None:
                return None
            record.name = agent_name
            record.updated_at = _utc_now()
            db.commit()
            db.refresh(record)
            return _record_to_agent_state(record)

    def set_session_name(self, session_id: str, session_name: str) -> SessionState | None:
        with self._session_factory() as db:
            record = db.get(AgentSessionRecord, session_id)
            if record is None:
                return None
            record.name = session_name
            record.updated_at = _utc_now()
            db.commit()
            return self._load_session_state(db, session_id)

    def list_home(self, *, recent_limit: int = 12) -> HomeResponse:
        with self._session_factory() as db:
            agent_records = db.scalars(
                select(AgentRecord)
                .options(joinedload(AgentRecord.sessions))
                .order_by(AgentRecord.updated_at.desc())
            ).unique().all()

            recent_rows = db.execute(
                select(
                    AgentSessionRecord,
                    AgentRecord,
                    func.count(SessionMessageRecord.id).label("message_count"),
                )
                .join(AgentRecord, AgentRecord.id == AgentSessionRecord.agent_id)
                .outerjoin(SessionMessageRecord, SessionMessageRecord.session_id == AgentSessionRecord.id)
                .group_by(AgentSessionRecord.id, AgentRecord.id)
                .order_by(func.coalesce(AgentSessionRecord.last_message_at, AgentSessionRecord.created_at).desc())
                .limit(recent_limit)
            ).all()

            agents = [
                AgentSummary(
                    id=record.id,
                    name=record.name,
                    mission=record.mission,
                    input_fields=[AgentField.model_validate(field) for field in record.input_fields],
                    output_fields=[AgentField.model_validate(field) for field in record.output_fields],
                    optimization=(
                        OptimizationMetadata.model_validate(record.optimization)
                        if record.optimization is not None
                        else None
                    ),
                    session_count=len(record.sessions),
                    updated_at=record.updated_at,
                    last_activity_at=_agent_last_activity(record),
                )
                for record in agent_records
            ]

            recent_sessions = [
                RecentSessionSummary(
                    session_id=session.id,
                    session_name=session.name,
                    agent_id=agent.id,
                    agent_name=agent.name,
                    mission=agent.mission,
                    updated_at=session.updated_at,
                    last_activity_at=session.last_message_at or session.created_at,
                    message_count=message_count,
                )
                for session, agent, message_count in recent_rows
            ]

            return HomeResponse(agents=agents, recent_sessions=recent_sessions)

    def _load_session_state(self, db: Session, session_id: str) -> SessionState | None:
        result = db.execute(
            select(AgentSessionRecord)
            .options(
                joinedload(AgentSessionRecord.agent),
                joinedload(AgentSessionRecord.messages),
            )
            .where(AgentSessionRecord.id == session_id)
        )
        record = result.unique().scalar_one_or_none()
        if record is None:
            return None
        return _record_to_session_state(record)


class InMemoryAgentStore:
    """Test double that matches the normalized persistence contract."""

    def __init__(self, id_factory: Callable[[], str] | None = None) -> None:
        self._id_factory = id_factory or (lambda: str(uuid.uuid4()))
        self._message_id = 0
        self._agents: dict[str, AgentState] = {}
        self._sessions: dict[str, SessionState] = {}

    def create_agent(self, agent: AgentStateCreate) -> SessionState:
        agent_id = self._id_factory()
        session_id = self._id_factory()
        now = _utc_now()
        agent_state = AgentState(
            id=agent_id,
            name=agent.name,
            input_fields=agent.input_fields,
            output_fields=agent.output_fields,
            mission=agent.mission,
            optimization=agent.optimization,
            optimization_examples=agent.optimization_examples,
            created_at=now,
            updated_at=now,
        )
        session_state = SessionState(
            id=session_id,
            agent_id=agent_id,
            name=None,
            created_at=now,
            updated_at=now,
            last_message_at=None,
            agent=agent_state,
            messages=[],
        )
        self._agents[agent_id] = agent_state
        self._sessions[session_id] = session_state
        return session_state

    def create_session(self, agent_id: str) -> SessionState | None:
        agent = self._agents.get(agent_id)
        if agent is None:
            return None
        now = _utc_now()
        session = SessionState(
            id=self._id_factory(),
            agent_id=agent_id,
            name=None,
            created_at=now,
            updated_at=now,
            last_message_at=None,
            agent=agent,
            messages=[],
        )
        self._sessions[session.id] = session
        return session

    def get_session(self, session_id: str) -> SessionState | None:
        return self._sessions.get(session_id)

    def append_turn(
        self,
        session_id: str,
        *,
        user_input: dict[str, ChatScalar | object],
        assistant_output: dict[str, object],
        reasoning: str | None = None,
    ) -> SessionState | None:
        session = self._sessions.get(session_id)
        if session is None:
            return None
        now = _utc_now()
        session.messages.append(
            SessionMessage(
                id=self._next_message_id(),
                role="user",
                content=user_input,
                created_at=now,
            )
        )
        session.messages.append(
            SessionMessage(
                id=self._next_message_id(),
                role="assistant",
                content=assistant_output,
                reasoning=reasoning,
                created_at=now,
            )
        )
        session.last_message_at = now
        session.updated_at = now
        return session

    def set_agent_name(self, agent_id: str, agent_name: str) -> AgentState | None:
        agent = self._agents.get(agent_id)
        if agent is None:
            return None
        agent.name = agent_name
        agent.updated_at = _utc_now()
        return agent

    def set_session_name(self, session_id: str, session_name: str) -> SessionState | None:
        session = self._sessions.get(session_id)
        if session is None:
            return None
        session.name = session_name
        session.updated_at = _utc_now()
        return session

    def list_home(self, *, recent_limit: int = 12) -> HomeResponse:
        session_list = sorted(
            self._sessions.values(),
            key=lambda item: item.last_message_at or item.created_at,
            reverse=True,
        )

        agents = []
        for agent in self._agents.values():
            related_sessions = [session for session in self._sessions.values() if session.agent_id == agent.id]
            agents.append(
                AgentSummary(
                    id=agent.id,
                    name=agent.name,
                    mission=agent.mission,
                    input_fields=agent.input_fields,
                    output_fields=agent.output_fields,
                    optimization=agent.optimization,
                    session_count=len(related_sessions),
                    updated_at=agent.updated_at,
                    last_activity_at=max(
                        (session.last_message_at or session.created_at for session in related_sessions),
                        default=None,
                    ),
                )
            )

        recent_sessions = [
            RecentSessionSummary(
                session_id=session.id,
                session_name=session.name,
                agent_id=session.agent_id,
                agent_name=session.agent.name,
                mission=session.agent.mission,
                updated_at=session.updated_at,
                last_activity_at=session.last_message_at or session.created_at,
                message_count=len(session.messages),
            )
            for session in session_list[:recent_limit]
        ]

        agents.sort(key=lambda item: item.updated_at, reverse=True)
        return HomeResponse(agents=agents, recent_sessions=recent_sessions)

    def _next_message_id(self) -> int:
        self._message_id += 1
        return self._message_id


def _record_to_agent_state(record: AgentRecord) -> AgentState:
    return AgentState(
        id=record.id,
        name=record.name,
        input_fields=[AgentField.model_validate(field) for field in record.input_fields],
        output_fields=[AgentField.model_validate(field) for field in record.output_fields],
        mission=record.mission,
        optimization=(
            OptimizationMetadata.model_validate(record.optimization)
            if record.optimization is not None
            else None
        ),
        optimization_examples=[
            OptimizationExample.model_validate(example)
            for example in record.optimization_examples
        ],
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def _record_to_session_state(record: AgentSessionRecord) -> SessionState:
    return SessionState(
        id=record.id,
        agent_id=record.agent_id,
        name=record.name,
        created_at=record.created_at,
        updated_at=record.updated_at,
        last_message_at=record.last_message_at,
        agent=_record_to_agent_state(record.agent),
        messages=[
            SessionMessage(
                id=message.id,
                role=message.role,
                content=message.content,
                reasoning=message.reasoning,
                created_at=message.created_at,
            )
            for message in record.messages
        ],
    )


def _agent_last_activity(record: AgentRecord) -> datetime | None:
    if not record.sessions:
        return None
    return max(
        (session.last_message_at or session.created_at for session in record.sessions),
        default=None,
    )


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)
