"""POST /api/v1/chat — send a message to an agent session.

Per 03-CONTEXT.md decisions:
- Rebuilds AutoPrompter() fresh per request (cheap — no IO until forward())
- Uses asyncio.to_thread + dspy.context(lm=lm) to run DSPy synchronously in a
  worker thread while explicitly injecting the configured LM.
  dspy.configure() stores the LM in thread-local storage, so worker threads
  spawned by asyncio.to_thread start without it — dspy.context remedies this.
- Returns a stable dict with {output, reasoning?}
- Unknown session_id → HTTP 404
- LM timeout → HTTP 504
- LM API failure → HTTP 502
"""
from __future__ import annotations

import json

import dspy
from fastapi import APIRouter, HTTPException, Request
from litellm.exceptions import APIConnectionError, ServiceUnavailableError
from litellm.exceptions import Timeout as LMTimeout

from modules.agent_namer import normalize_agent_name
from schemas.agent_schema import AgentField
from schemas.chat import ChatRequest, ChatResponse
from settings import settings

router = APIRouter(prefix="/api/v1", tags=["chat"])


def _format_turn_content(content: object) -> str:
    """Render prior turn content into a stable string for DSPy history."""
    if isinstance(content, dict):
        return json.dumps(content, ensure_ascii=True)
    return str(content)


@router.post("/chat", response_model=ChatResponse, response_model_exclude_none=True)
async def chat(body: ChatRequest, request: Request) -> ChatResponse:
    """Send a message to an existing agent session.

    Looks up the session spec, rebuilds an AutoPrompter instance, and runs the
    DSPy forward pass in a worker thread via asyncio.to_thread. The LM is
    explicitly injected via dspy.context because dspy.configure() uses
    thread-local storage that is not inherited by worker threads.

    Args:
        body: ChatRequest with session_id and structured agent_input.
        request: FastAPI Request (provides access to app.state).

    Returns:
        dict: {output, reasoning?} where output contains the structured fields
              declared by the session's output schema.

    Raises:
        HTTPException 404: session_id not found in app.state.sessions.
        HTTPException 502: LM API connection failure or service unavailable.
        HTTPException 504: LM call timed out.
    """
    sessions = request.app.state.sessions
    if body.session_id not in sessions:
        raise HTTPException(
            status_code=404,
            detail={"error": "session not found", "detail": ""},
        )

    spec = sessions[body.session_id]
    AutoPrompterClass = request.app.state.autoprompter_class
    lm = request.app.state.lm
    if body.model:
        lm = dspy.LM(
            body.model,
            api_key=settings.openrouter_api_key,
            api_base=settings.openrouter_api_base,
            cache=False,
        )

    # Format prior turns as "User: ...\nAssistant: ..." for the LM.
    prior = spec.get("history", [])
    history_str = "\n".join(
        f"{'User' if t['role'] == 'user' else 'Assistant'}: {_format_turn_content(t['content'])}"
        for t in prior
    )

    expected_keys = {field["name"] for field in spec["input_fields"]}
    if set(body.agent_input) != expected_keys:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "invalid agent input",
                "detail": "agent_input keys must exactly match the configured input schema",
            },
        )

    compiled_program = spec.get("compiled_program")

    # Call DSPy directly (blocking) with explicit lm context.
    try:
        with dspy.context(lm=lm):
            if compiled_program is None:
                instance = AutoPrompterClass(state_path=None)
                prediction = instance(
                    input_fields=[AgentField(**field) for field in spec["input_fields"]],
                    output_fields=[AgentField(**field) for field in spec["output_fields"]],
                    mission=spec["mission"],
                    agent_input=body.agent_input,
                    history=history_str,
                )
            else:
                prediction = compiled_program(
                    history=history_str,
                    **body.agent_input,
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
        # Safety net: any other LM-layer exception treated as 502.
        # Specific litellm exception types cover the common cases above.
        raise HTTPException(
            status_code=502,
            detail={"error": "LM error", "detail": str(exc)},
        )

    # Persist this turn so the next call has context.
    prediction_dict = prediction.toDict()
    reasoning = prediction_dict.pop("reasoning", None)

    spec["history"].append({"role": "user", "content": body.agent_input})
    spec["history"].append({"role": "assistant", "content": prediction_dict})

    agent_name = spec.get("agent_name")
    if agent_name is None:
        try:
            with dspy.context(lm=lm):
                naming_result = request.app.state.agent_namer_class()(mission=spec["mission"])
            agent_name = normalize_agent_name(getattr(naming_result, "agent_name", None))
            if agent_name is not None:
                spec["agent_name"] = agent_name
        except Exception:
            agent_name = None

    response = {"output": prediction_dict}
    if reasoning is not None:
        response["reasoning"] = reasoning
    if agent_name is not None:
        response["agent_name"] = agent_name
    return ChatResponse(**response)
