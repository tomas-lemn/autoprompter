"""POST /api/v1/agent — create or optimize an agent session from a structured spec."""
from __future__ import annotations

import asyncio
import uuid

import dspy
from fastapi import APIRouter, HTTPException, Request
from litellm.exceptions import APIConnectionError, ServiceUnavailableError
from litellm.exceptions import Timeout as LMTimeout

from schemas.agent import CreateAgentRequest, CreateAgentResponse
from schemas.agent_schema import AgentField
from schemas.optimizer import (
    OptimizationMetadata,
    OptimizeAgentRequest,
    OptimizeAgentResponse,
)
from modules.optimizer import validate_examples_against_schema

router = APIRouter(prefix="/api/v1", tags=["agent"])


def _build_session_spec(
    *,
    body: CreateAgentRequest,
    compiled_program: object | None = None,
    optimization: dict | None = None,
) -> dict:
    return {
        "input_fields": [field.model_dump() for field in body.input_fields],
        "output_fields": [field.model_dump() for field in body.output_fields],
        "mission": body.mission,
        "agent_name": None,
        "history": [],
        "compiled_program": compiled_program,
        "optimization": optimization,
    }


@router.post("/agent", response_model=CreateAgentResponse)
async def create_agent(
    body: CreateAgentRequest,
    request: Request,
) -> CreateAgentResponse:
    """Create a new agent session from a spec.

    Stores the spec in app.state.sessions and returns a session_id that
    the client uses for subsequent /chat calls.

    Args:
        body: CreateAgentRequest with structured input/output fields and mission.
        request: FastAPI Request (provides access to app.state.sessions).

    Returns:
        CreateAgentResponse with a UUID4 session_id string.
    """
    session_id = str(uuid.uuid4())
    request.app.state.sessions[session_id] = _build_session_spec(body=body)
    return CreateAgentResponse(session_id=session_id)


@router.post("/agent/optimize", response_model=OptimizeAgentResponse)
async def optimize_agent(
    body: OptimizeAgentRequest,
    request: Request,
) -> OptimizeAgentResponse:
    """Compile an optimized agent and store it in a new session."""
    compile_program = request.app.state.compile_optimized_program
    lm = request.app.state.lm
    try:
        validate_examples_against_schema(body.examples, body.input_fields, body.output_fields)
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail={"error": "invalid optimization examples", "detail": str(exc)},
        )

    try:
        compiled_program = await asyncio.to_thread(
            _compile_optimized_program,
            compile_program,
            lm,
            body,
        )
    except LMTimeout as exc:
        raise HTTPException(
            status_code=504,
            detail={"error": "LM timeout", "detail": str(exc)},
        )
    except (APIConnectionError, ServiceUnavailableError) as exc:
        raise HTTPException(
            status_code=502,
            detail={"error": "LM API failure", "detail": str(exc)},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={"error": "LM error", "detail": str(exc)},
        )

    session_id = str(uuid.uuid4())
    optimization = OptimizationMetadata(example_count=len(body.examples))
    request.app.state.sessions[session_id] = _build_session_spec(
        body=body,
        compiled_program=compiled_program,
        optimization=optimization.model_dump(),
    )
    return OptimizeAgentResponse(session_id=session_id, optimization=optimization)


def _compile_optimized_program(
    compile_program,
    lm: object,
    body: OptimizeAgentRequest,
):
    with dspy.context(lm=lm):
        return compile_program(
            input_fields=[AgentField(**field.model_dump()) for field in body.input_fields],
            output_fields=[AgentField(**field.model_dump()) for field in body.output_fields],
            mission=body.mission,
            examples=body.examples,
        )
