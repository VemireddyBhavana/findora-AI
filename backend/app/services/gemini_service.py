"""Secure Google Gemini API client with structured JSON output, retries, timeout, and concurrency control."""

import json
import random
import threading
import time
from typing import Any, TypeVar

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, ValidationError

from app.config import settings

STATUS_CACHE_TTL_SECONDS = 300
T = TypeVar("T", bound=BaseModel)


class GeminiExecutionError(Exception):
    """Sanitized exception raised when a Gemini API request fails."""

    def __init__(self, message: str, error_type: str = "GeminiError", retryable: bool = False):
        super().__init__(message)
        self.message = message
        self.error_type = error_type
        self.retryable = retryable


class GeminiService:
    """Wrapper around the official google-genai SDK with strict credential isolation."""

    def __init__(self) -> None:
        self._api_key = settings.GEMINI_API_KEY
        self._model = settings.GEMINI_MODEL
        self._verified_model: str | None = None
        self._verified_at: float = 0.0
        self._semaphore = threading.BoundedSemaphore(
            max(1, settings.GEMINI_MAX_CONCURRENCY)
        )

    @property
    def is_api_key_configured(self) -> bool:
        """Return whether a Gemini API key is present in environment settings."""
        return bool(self._api_key)

    @property
    def is_model_configured(self) -> bool:
        """Return whether a Gemini model identifier is configured."""
        return bool(self._model)

    @property
    def model_name(self) -> str:
        """Return the configured Gemini model identifier."""
        return self._model

    def _create_client(self, timeout_seconds: int | None = None) -> genai.Client:
        """Instantiate an authenticated google-genai client server-side."""
        if not self.is_api_key_configured:
            raise GeminiExecutionError(
                "Gemini API key is not configured.",
                error_type="ConfigurationError",
                retryable=False,
            )
        timeout_ms = (timeout_seconds or settings.GEMINI_TIMEOUT_SECONDS) * 1000
        return genai.Client(
            api_key=self._api_key,
            http_options=types.HttpOptions(timeout=timeout_ms),
        )

    def get_status(self) -> dict[str, Any]:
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

        last_exc: Exception | None = None
        for attempt in range(2):
            try:
                client = self._create_client(timeout_seconds=15)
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
            except (
                GeminiExecutionError,
                genai_errors.APIError,
                httpx.HTTPError,
                TimeoutError,
                ConnectionError,
                OSError,
                ValueError,
            ) as exc:
                last_exc = exc
                if attempt == 0 and self._is_retryable_exception(exc):
                    time.sleep(0.5)
                    continue
                break

        self._verified_model = None
        self._verified_at = 0.0
        error_type = type(last_exc).__name__ if last_exc else "GeminiError"
        return {
            "configured": True,
            "model_configured": True,
            "model": self._model,
            "operational": False,
            "status": "unavailable",
            "message": f"Gemini API verification failed ({error_type}). Check API key and model configuration.",
        }

    @staticmethod
    def _is_retryable_exception(exc: Exception) -> bool:
        if isinstance(exc, GeminiExecutionError):
            return exc.retryable
        if isinstance(exc, genai_errors.APIError):
            code = getattr(exc, "code", None)
            return code in (429, 500, 502, 503, 504)
        return isinstance(
            exc,
            (
                TimeoutError,
                ConnectionError,
                httpx.TimeoutException,
                httpx.TransportError,
            ),
        )

    def _run_with_retries(self, fn):
        """Execute a Gemini SDK call with concurrency limit and exponential backoff."""
        max_attempts = max(1, settings.GEMINI_MAX_RETRIES + 1)
        last_exc: Exception | None = None

        for attempt in range(max_attempts):
            try:
                with self._semaphore:
                    return fn()
            except Exception as exc:
                last_exc = exc
                retryable = self._is_retryable_exception(exc)
                if not retryable or attempt >= max_attempts - 1:
                    self._verified_at = 0.0
                    if isinstance(exc, GeminiExecutionError):
                        raise
                    err_name = type(exc).__name__
                    code = getattr(exc, "code", None)
                    detail = f"Gemini request failed ({err_name}" + (
                        f", HTTP {code}" if code else ""
                    ) + ")."
                    raise GeminiExecutionError(
                        detail, error_type=err_name, retryable=retryable
                    ) from exc

                delay = min(6.0, 1.0 * (2**attempt) + random.uniform(0.15, 0.65))
                time.sleep(delay)

        raise GeminiExecutionError(
            f"Gemini request failed ({type(last_exc).__name__ if last_exc else 'Unknown'})."
        )

    def generate_structured_json(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_schema: type[T],
        images: list[tuple[bytes, str]] | None = None,
        temperature: float = 0.1,
    ) -> tuple[T, int]:
        """Call Gemini and return a validated Pydantic model alongside execution duration_ms."""
        if not self.is_api_key_configured or not self.is_model_configured:
            raise GeminiExecutionError(
                "Gemini API key or model is not configured.",
                error_type="ConfigurationError",
            )

        contents: list[Any] = [prompt]
        if images:
            for img_bytes, mime_type in images:
                contents.append(types.Part.from_bytes(data=img_bytes, mime_type=mime_type))

        start = time.perf_counter()

        def _invoke():
            client = self._create_client()
            resp = client.models.generate_content(
                model=self._model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                    temperature=temperature,
                ),
            )
            raw_text = (getattr(resp, "text", None) or "").strip()
            if not raw_text:
                raise GeminiExecutionError(
                    "Gemini returned an empty response.",
                    error_type="EmptyResponseError",
                    retryable=True,
                )
            try:
                parsed = json.loads(raw_text)
                return response_schema.model_validate(parsed)
            except (json.JSONDecodeError, ValidationError) as exc:
                raise GeminiExecutionError(
                    f"Gemini returned invalid structured JSON ({type(exc).__name__}).",
                    error_type="InvalidStructuredResponse",
                    retryable=True,
                ) from exc

        validated = self._run_with_retries(_invoke)
        duration_ms = max(1, int((time.perf_counter() - start) * 1000))
        return validated, duration_ms

    def generate_text(
        self,
        *,
        system_instruction: str,
        prompt: str,
        temperature: float = 0.3,
        max_output_tokens: int = 600,
    ) -> tuple[str, int]:
        """Call Gemini for grounded conversational text output."""
        if not self.is_api_key_configured or not self.is_model_configured:
            raise GeminiExecutionError(
                "Gemini API key or model is not configured.",
                error_type="ConfigurationError",
            )

        start = time.perf_counter()

        def _invoke():
            client = self._create_client()
            resp = client.models.generate_content(
                model=self._model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=temperature,
                    max_output_tokens=max_output_tokens,
                ),
            )
            text = (getattr(resp, "text", None) or "").strip()
            if not text:
                raise GeminiExecutionError(
                    "Gemini returned an empty text response.",
                    error_type="EmptyResponseError",
                    retryable=True,
                )
            return text

        text = self._run_with_retries(_invoke)
        duration_ms = max(1, int((time.perf_counter() - start) * 1000))
        return text, duration_ms


gemini_service = GeminiService()
