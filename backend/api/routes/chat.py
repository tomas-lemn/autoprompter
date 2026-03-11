"""Send a message to an existing persisted agent session."""
from __future__ import annotations

import asyncio
import json

import dspy
from fastapi import APIRouter, HTTPException, Request
from litellm.exceptions import APIConnectionError, ServiceUnavailableError
from litellm.exceptions import Timeout as LMTimeout

from modules.session_namer import normalize_session_name
from schemas.agent_schema import AgentField
from schemas.chat import ChatRequest, ChatResponse
from schemas.session_state import SessionState
from settings import settings

router = APIRouter(prefix="/api/v1", tags=["chat"])


def _format_turn_content(content: object) -> str:
    """Render persisted turn content into a stable string for DSPy history."""
    if isinstance(content, dict):
        return json.dumps(content, ensure_ascii=True, sort_keys=True)
    return str(content)


def _compile_optimized_program_for_agent(
    request: Request,
    spec: SessionState,
    lm: object,
):
    with dspy.context(lm=lm):
        return request.app.state.compile_optimized_program(
            input_fields=spec.agent.input_fields,
            output_fields=spec.agent.output_fields,
            mission=spec.agent.mission,
            examples=spec.agent.optimization_examples,
        )


@router.post("/chat", response_model=ChatResponse, response_model_exclude_none=True)
async def chat(body: ChatRequest, request: Request) -> ChatResponse:
    """Send a message to an existing agent session."""
    store = request.app.state.agent_store
    spec = store.get_session(body.session_id)
    if spec is None:
        raise HTTPException(
            status_code=404,
            detail={"error": "session not found", "detail": ""},
        )

    AutoPrompterClass = request.app.state.autoprompter_class
    lm = request.app.state.lm
    if body.model:
        lm = dspy.LM(
            body.model,
            api_key=settings.openrouter_api_key,
            api_base=settings.openrouter_api_base,
            cache=False,
        )

    history_str = "\n".join(
        f"{'User' if message.role == 'user' else 'Assistant'}: {_format_turn_content(message.content)}"
        for message in spec.messages
    )

    expected_keys = {field.name for field in spec.agent.input_fields}
    if set(body.agent_input) != expected_keys:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "invalid agent input",
                "detail": "agent_input keys must exactly match the configured input schema",
            },
        )

    try:
        compiled_program = request.app.state.compiled_program_cache.get(spec.agent.id)
        if (
            compiled_program is None
            and spec.agent.optimization is not None
            and len(spec.agent.optimization_examples) > 0
        ):
            compiled_program = _compile_optimized_program_for_agent(request, spec, lm)
            request.app.state.compiled_program_cache[spec.agent.id] = compiled_program

        with dspy.context(lm=lm):
            if compiled_program is None:
                instance = AutoPrompterClass(state_path=None)
                prediction = instance(
                    input_fields=[AgentField(**field.model_dump()) for field in spec.agent.input_fields],
                    output_fields=[AgentField(**field.model_dump()) for field in spec.agent.output_fields],
                    mission=spec.agent.mission,
                    agent_input=body.agent_input,
                    history=history_str,
                )
            else:
                prediction = compiled_program(history=history_str, **body.agent_input)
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

    prediction_dict = prediction.toDict()
    reasoning = prediction_dict.pop("reasoning", None)
    was_first_turn = len(spec.messages) == 0
    spec = store.append_turn(
        body.session_id,
        user_input=body.agent_input,
        assistant_output=prediction_dict,
        reasoning=reasoning,
    )
    if spec is None:
        raise HTTPException(
            status_code=404,
            detail={"error": "session not found", "detail": ""},
        )

    session_name = None
    if was_first_turn and spec.name is None:
        session_name = await _generate_session_name(request, spec.agent.name, body.agent_input)
        if session_name is not None:
            store.set_session_name(body.session_id, session_name)

    response = {"output": prediction_dict}
    if reasoning is not None:
        response["reasoning"] = reasoning
    if spec.agent.name is not None:
        response["agent_name"] = spec.agent.name
    if session_name is not None:
        response["session_name"] = session_name
    return ChatResponse(**response)


async def _generate_session_name(
    request: Request,
    agent_name: str | None,
    first_user_message: dict[str, object],
) -> str | None:
    if not agent_name:
        return None

    message = _format_turn_content(first_user_message)
    try:
        with dspy.context(lm=request.app.state.lm):
            prediction = await asyncio.to_thread(
                request.app.state.session_namer_class(),
                agent_name=agent_name,
                first_user_message=message,
            )
    except Exception:
        return None
    return normalize_session_name(getattr(prediction, "session_name", None))
