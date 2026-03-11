"""SQLAlchemy ORM models for agents, sessions, and persisted messages."""
from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from db.base import Base


class AgentRecord(Base):
    """Stable agent definition shared across many chat sessions."""

    __tablename__ = "agents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    mission: Mapped[str] = mapped_column(Text, nullable=False)
    input_fields: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
    output_fields: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
    optimization: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    optimization_examples: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    sessions: Mapped[list["AgentSessionRecord"]] = relationship(
        back_populates="agent",
        cascade="all, delete-orphan",
    )


class AgentSessionRecord(Base):
    """One persisted chat session for a given agent."""

    __tablename__ = "agent_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    agent_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("agents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
    last_message_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    agent: Mapped[AgentRecord] = relationship(back_populates="sessions")
    messages: Mapped[list["SessionMessageRecord"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="SessionMessageRecord.created_at, SessionMessageRecord.id",
    )


class SessionMessageRecord(Base):
    """Append-only persisted message history for a session."""

    __tablename__ = "session_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("agent_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    reasoning: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    session: Mapped[AgentSessionRecord] = relationship(back_populates="messages")
