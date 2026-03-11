"""Session detail read routes."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from schemas.session import SessionAgentResponse, SessionDetailResponse, SessionMessageResponse

router = APIRouter(prefix="/api/v1", tags=["sessions"])


@router.get("/sessions/{session_id}", response_model=SessionDetailResponse, response_model_exclude_none=True)
async def get_session(session_id: str, request: Request) -> SessionDetailResponse:
    """Return the persisted session detail used by the chat UI."""
    session = request.app.state.agent_store.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=404,
            detail={"error": "session not found", "detail": ""},
        )

    return SessionDetailResponse(
        session_id=session.id,
        session_name=session.name,
        created_at=session.created_at,
        updated_at=session.updated_at,
        last_message_at=session.last_message_at,
        agent=SessionAgentResponse(
            id=session.agent.id,
            name=session.agent.name,
            mission=session.agent.mission,
            input_fields=session.agent.input_fields,
            output_fields=session.agent.output_fields,
            optimization=session.agent.optimization,
        ),
        messages=[
            SessionMessageResponse(
                id=message.id,
                role=message.role,
                content=message.content,
                reasoning=message.reasoning,
                created_at=message.created_at,
            )
            for message in session.messages
        ],
    )
