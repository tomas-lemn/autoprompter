"""Read routes for the shared home dashboard."""
from __future__ import annotations

from fastapi import APIRouter, Request

from schemas.home import HomeResponse

router = APIRouter(prefix="/api/v1", tags=["home"])


@router.get("/home", response_model=HomeResponse)
async def get_home(request: Request) -> HomeResponse:
    """Return the shared dashboard payload."""
    return request.app.state.agent_store.list_home()
