"""POST /api/v1/chat — send a message to an agent session.

Per 03-CONTEXT.md decisions:
- Rebuilds AutoPrompter() fresh per request (cheap — no IO until forward())
- Wraps instance.forward with dspy.asyncify() — NEVER calls forward() synchronously
- Returns prediction.toDict() — all DSPy Prediction fields (reasoning + agent_output minimum)
- Unknown session_id → HTTP 404
- LM timeout → HTTP 504
- LM API failure → HTTP 502
"""
from __future__ import annotations

import dspy
from fastapi import APIRouter, HTTPException, Request
from litellm.exceptions import APIConnectionError, ServiceUnavailableError
from litellm.exceptions import Timeout as LMTimeout

from schemas.chat import ChatRequest

router = APIRouter(prefix="/api/v1", tags=["chat"])


@router.post("/chat")
async def chat(body: ChatRequest, request: Request) -> dict:
    """Send a message to an existing agent session.

    Looks up the session spec, rebuilds an AutoPrompter instance, wraps
    instance.forward with dspy.asyncify(), and awaits the result.

    Args:
        body: ChatRequest with session_id and agent_input.
        request: FastAPI Request (provides access to app.state).

    Returns:
        dict: prediction.toDict() — all fields from the DSPy Prediction
              (always includes 'reasoning' and 'agent_output' from ChainOfThought).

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

    # Rebuild AutoPrompter per request — cheap (no IO until forward()).
    # state_path=None skips .json load (LM is configured globally via dspy.configure in lifespan).
    instance = AutoPrompterClass(state_path=None)

    # Wrap the BOUND METHOD — not the class, not the instance.
    # dspy.asyncify(instance.forward) propagates thread-local DSPy config
    # (including the LM configured in lifespan) into the worker thread.
    async_forward = dspy.asyncify(instance.forward)

    try:
        prediction = await async_forward(
            input_description=spec["input_description"],
            output_description=spec["output_description"],
            mission=spec["mission"],
            agent_input=body.agent_input,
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

    # prediction.toDict() — camelCase, verified in dspy 3.1.3.
    # Do NOT use dict(prediction) or prediction.to_dict() — neither is the public API.
    return prediction.toDict()
