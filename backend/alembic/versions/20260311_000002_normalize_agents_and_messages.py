"""normalize agent sessions into agents and session messages"""
from __future__ import annotations

import uuid
from datetime import timedelta

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "20260311_000002"
down_revision = "20260311_000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    agents_table = sa.table(
        "agents",
        sa.column("id", sa.String()),
        sa.column("name", sa.String()),
        sa.column("mission", sa.Text()),
        sa.column("input_fields", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("output_fields", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("optimization", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("optimization_examples", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    sessions_table = sa.table(
        "agent_sessions",
        sa.column("id", sa.String()),
        sa.column("agent_id", sa.String()),
        sa.column("name", sa.String()),
        sa.column("last_message_at", sa.DateTime(timezone=True)),
    )
    messages_table = sa.table(
        "session_messages",
        sa.column("session_id", sa.String()),
        sa.column("role", sa.String()),
        sa.column("content", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("reasoning", sa.Text()),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )

    op.create_table(
        "agents",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(), nullable=True),
        sa.Column("mission", sa.Text(), nullable=False),
        sa.Column("input_fields", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("output_fields", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("optimization", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "optimization_examples",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "session_messages",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("session_id", sa.String(length=36), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("content", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("reasoning", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["session_id"], ["agent_sessions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_session_messages_session_id", "session_messages", ["session_id"])

    op.add_column("agent_sessions", sa.Column("agent_id", sa.String(length=36), nullable=True))
    op.add_column("agent_sessions", sa.Column("name", sa.String(), nullable=True))
    op.add_column("agent_sessions", sa.Column("last_message_at", sa.DateTime(timezone=True), nullable=True))

    bind = op.get_bind()
    legacy_sessions = bind.execute(
        sa.text(
            """
            SELECT id, mission, agent_name, input_fields, output_fields, history,
                   optimization, optimization_examples, created_at, updated_at
            FROM agent_sessions
            """
        )
    ).mappings()

    for legacy in legacy_sessions:
        agent_id = str(uuid.uuid4())
        bind.execute(
            agents_table.insert().values(
                id=agent_id,
                name=legacy["agent_name"],
                mission=legacy["mission"],
                input_fields=legacy["input_fields"],
                output_fields=legacy["output_fields"],
                optimization=legacy["optimization"],
                optimization_examples=legacy["optimization_examples"],
                created_at=legacy["created_at"],
                updated_at=legacy["updated_at"],
            ),
        )

        history = legacy["history"] or []
        last_message_at = legacy["updated_at"] if history else None
        bind.execute(
            sessions_table.update()
            .where(sessions_table.c.id == legacy["id"])
            .values(agent_id=agent_id, name=None, last_message_at=last_message_at)
        )

        created_at = legacy["created_at"]
        for index, message in enumerate(history):
            bind.execute(
                messages_table.insert().values(
                    session_id=legacy["id"],
                    role=message.get("role", "assistant"),
                    content=message.get("content", {}),
                    reasoning=None,
                    created_at=created_at + timedelta(microseconds=index),
                )
            )
    
    op.alter_column("agent_sessions", "agent_id", nullable=False)
    op.create_foreign_key(
        "fk_agent_sessions_agent_id_agents",
        "agent_sessions",
        "agents",
        ["agent_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_agent_sessions_agent_id", "agent_sessions", ["agent_id"])

    op.drop_column("agent_sessions", "mission")
    op.drop_column("agent_sessions", "agent_name")
    op.drop_column("agent_sessions", "input_fields")
    op.drop_column("agent_sessions", "output_fields")
    op.drop_column("agent_sessions", "history")
    op.drop_column("agent_sessions", "optimization")
    op.drop_column("agent_sessions", "optimization_examples")


def downgrade() -> None:
    sessions_table = sa.table(
        "agent_sessions",
        sa.column("id", sa.String()),
        sa.column("mission", sa.Text()),
        sa.column("agent_name", sa.String()),
        sa.column("input_fields", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("output_fields", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("history", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("optimization", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("optimization_examples", postgresql.JSONB(astext_type=sa.Text())),
    )

    op.add_column(
        "agent_sessions",
        sa.Column(
            "optimization_examples",
            postgresql.JSONB(astext_type=sa.Text()),
            autoincrement=False,
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    op.add_column(
        "agent_sessions",
        sa.Column(
            "optimization",
            postgresql.JSONB(astext_type=sa.Text()),
            autoincrement=False,
            nullable=True,
        ),
    )
    op.add_column(
        "agent_sessions",
        sa.Column(
            "history",
            postgresql.JSONB(astext_type=sa.Text()),
            autoincrement=False,
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    op.add_column("agent_sessions", sa.Column("output_fields", postgresql.JSONB(astext_type=sa.Text()), nullable=False))
    op.add_column("agent_sessions", sa.Column("input_fields", postgresql.JSONB(astext_type=sa.Text()), nullable=False))
    op.add_column("agent_sessions", sa.Column("agent_name", sa.String(), nullable=True))
    op.add_column("agent_sessions", sa.Column("mission", sa.String(), nullable=False, server_default=""))

    bind = op.get_bind()
    sessions = bind.execute(
        sa.text(
            """
            SELECT s.id, s.agent_id, s.created_at, a.name, a.mission, a.input_fields,
                   a.output_fields, a.optimization, a.optimization_examples
            FROM agent_sessions s
            JOIN agents a ON a.id = s.agent_id
            """
        )
    ).mappings()
    history_rows = bind.execute(
        sa.text(
            """
            SELECT session_id, role, content
            FROM session_messages
            ORDER BY created_at ASC, id ASC
            """
        )
    ).mappings()

    history_map: dict[str, list[dict[str, object]]] = {}
    for row in history_rows:
        history_map.setdefault(row["session_id"], []).append(
            {"role": row["role"], "content": row["content"]}
        )

    for session in sessions:
        bind.execute(
            sessions_table.update()
            .where(sessions_table.c.id == session["id"])
            .values(
                mission=session["mission"],
                agent_name=session["name"],
                input_fields=session["input_fields"],
                output_fields=session["output_fields"],
                history=history_map.get(session["id"], []),
                optimization=session["optimization"],
                optimization_examples=session["optimization_examples"],
            )
        )

    op.drop_constraint("fk_agent_sessions_agent_id_agents", "agent_sessions", type_="foreignkey")
    op.drop_index("ix_agent_sessions_agent_id", table_name="agent_sessions")
    op.drop_column("agent_sessions", "last_message_at")
    op.drop_column("agent_sessions", "name")
    op.drop_column("agent_sessions", "agent_id")

    op.drop_index("ix_session_messages_session_id", table_name="session_messages")
    op.drop_table("session_messages")
    op.drop_table("agents")
