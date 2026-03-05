"""POST /api/v1/agent — create an agent session from a spec.

Stores {input_description, output_description, mission} in app.state.sessions
keyed by a UUID4 session_id string. Sessions live until server restart.
No TTL, no DELETE endpoint (personal tool; deferred per 03-CONTEXT.md).
"""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Request

from schemas.agent import CreateAgentRequest, CreateAgentResponse

router = APIRouter(prefix="/api/v1", tags=["agent"])


@router.post("/agent", response_model=CreateAgentResponse)
async def create_agent(
    body: CreateAgentRequest,
    request: Request,
) -> CreateAgentResponse:
    """Create a new agent session from a spec.

    Stores the spec in app.state.sessions and returns a session_id that
    the client uses for subsequent /chat calls.

    Args:
        body: CreateAgentRequest with input_description, output_description, mission.
        request: FastAPI Request (provides access to app.state.sessions).

    Returns:
        CreateAgentResponse with a UUID4 session_id string.
    """
    session_id = str(uuid.uuid4())
    request.app.state.sessions[session_id] = {
        "input_description": body.input_description,
        "output_description": body.output_description,
        "mission": body.mission,
        "history": [],  # list of {"role": "user"|"assistant", "content": str}
    }
    return CreateAgentResponse(session_id=session_id)
