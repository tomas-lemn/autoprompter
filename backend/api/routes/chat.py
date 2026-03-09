"""POST /api/v1/chat — send a message to an agent session.

Per 03-CONTEXT.md decisions:
- Rebuilds AutoPrompter() fresh per request (cheap — no IO until forward())
- Uses asyncio.to_thread + dspy.context(lm=lm) to run DSPy synchronously in a
  worker thread while explicitly injecting the configured LM.
  dspy.configure() stores the LM in thread-local storage, so worker threads
  spawned by asyncio.to_thread start without it — dspy.context remedies this.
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
from settings import settings

router = APIRouter(prefix="/api/v1", tags=["chat"])


@router.post("/chat")
async def chat(body: ChatRequest, request: Request) -> dict:
    """Send a message to an existing agent session.

    Looks up the session spec, rebuilds an AutoPrompter instance, and runs the
    DSPy forward pass in a worker thread via asyncio.to_thread. The LM is
    explicitly injected via dspy.context because dspy.configure() uses
    thread-local storage that is not inherited by worker threads.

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
        f"{'User' if t['role'] == 'user' else 'Assistant'}: {t['content']}"
        for t in prior
    )

    # Rebuild AutoPrompter per request — cheap (no IO until forward()).
    instance = AutoPrompterClass(state_path=None)

    # Call DSPy directly (blocking) with explicit lm context.
    try:
        with dspy.context(lm=lm):
            prediction = instance(
                input_description=spec["input_description"],
                output_description=spec["output_description"],
                mission=spec["mission"],
                agent_input=body.agent_input,
                history=history_str,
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
    spec["history"].append({"role": "user", "content": body.agent_input})
    spec["history"].append({"role": "assistant", "content": prediction.agent_output})

    # prediction.toDict() — camelCase, verified in dspy 3.1.3.
    # Do NOT use dict(prediction) or prediction.to_dict() — neither is the public API.
    return prediction.toDict()
