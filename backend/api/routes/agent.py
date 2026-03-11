"""Agent creation, optimization, and new-session routes."""
from __future__ import annotations

import asyncio

import dspy
from fastapi import APIRouter, HTTPException, Request
from litellm.exceptions import APIConnectionError, ServiceUnavailableError
from litellm.exceptions import Timeout as LMTimeout

from modules.agent_namer import normalize_agent_name
from schemas.agent import CreateAgentRequest, CreateAgentResponse
from schemas.agent_schema import AgentField
from schemas.optimizer import (
    OptimizationMetadata,
    OptimizeAgentRequest,
    OptimizeAgentResponse,
)
from schemas.session import NewSessionResponse
from schemas.session_state import AgentStateCreate
from modules.optimizer import validate_examples_against_schema

router = APIRouter(prefix="/api/v1", tags=["agents"])


@router.post("/agents", response_model=CreateAgentResponse, response_model_exclude_none=True)
async def create_agent(
    body: CreateAgentRequest,
    request: Request,
) -> CreateAgentResponse:
    """Create a named agent and its first session."""
    agent_name = await _generate_agent_name(request, body.mission)
    created = request.app.state.agent_store.create_agent(
        AgentStateCreate(
            name=agent_name,
            input_fields=body.input_fields,
            output_fields=body.output_fields,
            mission=body.mission,
        )
    )
    return CreateAgentResponse(
        agent_id=created.agent.id,
        agent_name=created.agent.name,
        session_id=created.id,
    )


@router.post("/agents/optimize", response_model=OptimizeAgentResponse, response_model_exclude_none=True)
async def optimize_agent(
    body: OptimizeAgentRequest,
    request: Request,
) -> OptimizeAgentResponse:
    """Compile an optimized agent and create its first session."""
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

    optimization = OptimizationMetadata(example_count=len(body.examples))
    agent_name = await _generate_agent_name(request, body.mission)
    created = request.app.state.agent_store.create_agent(
        AgentStateCreate(
            name=agent_name,
            input_fields=body.input_fields,
            output_fields=body.output_fields,
            mission=body.mission,
            optimization=optimization,
            optimization_examples=body.examples,
        )
    )
    request.app.state.compiled_program_cache[created.agent.id] = compiled_program
    return OptimizeAgentResponse(
        agent_id=created.agent.id,
        agent_name=created.agent.name,
        session_id=created.id,
        optimization=optimization,
    )


@router.post("/agents/{agent_id}/sessions", response_model=NewSessionResponse)
async def create_session(agent_id: str, request: Request) -> NewSessionResponse:
    """Create a new empty session for an existing agent."""
    created = request.app.state.agent_store.create_session(agent_id)
    if created is None:
        raise HTTPException(
            status_code=404,
            detail={"error": "agent not found", "detail": ""},
        )
    return NewSessionResponse(session_id=created.id)


async def _generate_agent_name(request: Request, mission: str) -> str | None:
    try:
        with dspy.context(lm=request.app.state.lm):
            prediction = await asyncio.to_thread(
                request.app.state.agent_namer_class(),
                mission=mission,
            )
    except Exception:
        return None
    return normalize_agent_name(getattr(prediction, "agent_name", None))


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
