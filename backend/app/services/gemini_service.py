"""Secure Google Gemini API client foundation using the official google-genai SDK."""

import time
from typing import Any, Dict, Optional
from google import genai
from google.genai import types

from app.config import settings

STATUS_CACHE_TTL_SECONDS = 300


class GeminiService:
    """Wrapper around the official google-genai SDK with strict credential isolation."""

    def __init__(self) -> None:
        self._api_key = settings.GEMINI_API_KEY
        self._model = settings.GEMINI_MODEL
        self._verified_model: Optional[str] = None
        self._verified_at: float = 0.0

    @property
    def is_api_key_configured(self) -> bool:
        """Return whether a Gemini API key is present in environment settings."""
        return bool(self._api_key)

    @property
    def is_model_configured(self) -> bool:
        """Return whether a Gemini model identifier is configured."""
        return bool(self._model)

    def _create_client(self) -> genai.Client:
        """Instantiate an authenticated google-genai client server-side."""
        if not self.is_api_key_configured:
            raise ValueError("Gemini API key is not configured.")
        return genai.Client(api_key=self._api_key)

    def get_status(self) -> Dict[str, Any]:
        """Return Gemini configuration presence and live operational verification.

        Never exposes the API key and never reports operational status unless
        an actual generate_content request succeeds for the configured model.
        """
        if not self.is_api_key_configured:
            return {
                "configured": False,
                "model_configured": self.is_model_configured,
                "model": self._model or None,
                "operational": False,
                "status": "pending",
                "message": "AI integration is pending: GEMINI_API_KEY is not configured.",
            }

        if not self.is_model_configured:
            return {
                "configured": True,
                "model_configured": False,
                "model": None,
                "operational": False,
                "status": "pending",
                "message": "AI integration is pending: GEMINI_MODEL is not configured.",
            }

        if (
            self._verified_model == self._model
            and (time.monotonic() - self._verified_at) < STATUS_CACHE_TTL_SECONDS
        ):
            return {
                "configured": True,
                "model_configured": True,
                "model": self._model,
                "operational": True,
                "status": "operational",
                "message": "Gemini API connection verified.",
            }

        try:
            client = self._create_client()
            client.models.generate_content(
                model=self._model,
                contents="OK",
                config=types.GenerateContentConfig(max_output_tokens=4),
            )
            self._verified_model = self._model
            self._verified_at = time.monotonic()
            return {
                "configured": True,
                "model_configured": True,
                "model": self._model,
                "operational": True,
                "status": "operational",
                "message": "Gemini API connection verified.",
            }
        except Exception as exc:
            self._verified_model = None
            self._verified_at = 0.0
            error_type = type(exc).__name__
            return {
                "configured": True,
                "model_configured": True,
                "model": self._model,
                "operational": False,
                "status": "unavailable",
                "message": f"Gemini API verification failed ({error_type}). Check API key and model configuration.",
            }


gemini_service = GeminiService()
