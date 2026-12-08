"""Shared pytest fixtures for deterministic test isolation."""

import pytest

from app.utils.security import auth_rate_limiter


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    """Ensure per-test auth rate limiter state does not leak across unrelated test cases."""
    auth_rate_limiter.reset()
    yield
    auth_rate_limiter.reset()
