"""Application settings.

Reads from .env file and environment variables via pydantic-settings v2.
Uses SettingsConfigDict (not class Config — that is pydantic v1 / deprecated).

Environment variables (case-insensitive):
    OPENROUTER_API_KEY: OpenRouter API key (required for LM calls)
    DEFAULT_MODEL: OpenRouter model slug (default: google/gemma-3n-e4b-it:free)
    ALLOWED_ORIGINS: Comma-separated list of CORS origins (default: http://localhost:4321)
"""
from __future__ import annotations

from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openrouter_api_key: str = ""
    default_model: str = "google/gemma-3n-e4b-it:free"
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
