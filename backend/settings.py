"""Application settings.

Reads from .env file and environment variables via pydantic-settings v2.
Uses SettingsConfigDict (not class Config — that is pydantic v1 / deprecated).

Environment variables (case-insensitive) — all required unless noted:
    DATABASE_URL:        PostgreSQL SQLAlchemy URL
    OPENROUTER_API_KEY:  OpenRouter API key
    OPENROUTER_API_BASE: OpenRouter base URL (e.g. https://openrouter.ai/api/v1)
    DEFAULT_MODEL:       Model slug with provider prefix (e.g. openrouter/google/gemini-3.1-flash-lite-preview)
    ALLOWED_ORIGINS:     Comma-separated allowed CORS origins (optional, default: http://localhost:4321)

Note: The project .env file always takes precedence over shell-set environment
variables (e.g. stale keys in ~/.zshrc). This is achieved by calling
dotenv.load_dotenv(override=True) before pydantic-settings reads values.
"""

from __future__ import annotations

from pathlib import Path
from typing import List

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

# Resolve .env from the project root (one level above this file's directory),
# so it works regardless of the CWD when uvicorn starts.
_ENV_FILE = Path(__file__).parent.parent / ".env"

# Force-load .env into os.environ with override=True so the project .env always
# wins over environment variables inherited from the shell (e.g. stale API keys
# set in ~/.zshrc or ~/.bash_profile).
load_dotenv(_ENV_FILE, override=True)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str
    openrouter_api_key: str
    openrouter_api_base: str
    default_model: str
    allowed_origins: str = "http://localhost:4321"

    def get_cors_origins(self) -> List[str]:
        """Parse ALLOWED_ORIGINS env var and always include http://localhost:4321.

        Strips whitespace around each origin and filters empty strings.
        http://localhost:4321 is always present (dev frontend port).
        """
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        if "http://localhost:4321" not in origins:
            origins.append("http://localhost:4321")
        return origins


settings = Settings()
