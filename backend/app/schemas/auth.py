"""Pydantic schemas for authentication and user profile operations."""

from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator


class UserRegisterRequest(BaseModel):
    """Payload for new user registration (role is always assigned as 'user')."""

    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    institution_name: str | None = Field(default=None, max_length=200)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        """Trim and validate non-empty display name."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        """Normalize email address to lowercase without whitespace."""
        return str(value).strip().lower()

    @field_validator("institution_name")
    @classmethod
    def clean_institution(cls, value: str | None) -> str | None:
        """Trim optional institution name or return None if blank."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class UserLoginRequest(BaseModel):
    """Payload for credential login."""

    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        """Normalize login email address to lowercase."""
        return str(value).strip().lower()


class UserUpdateRequest(BaseModel):
    """Permitted profile fields for authenticated self-updates."""

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    institution_name: str | None = Field(default=None, max_length=200)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        """Trim and validate updated display name when provided."""
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("institution_name")
    @classmethod
    def clean_institution(cls, value: str | None) -> str | None:
        """Trim optional institution update string."""
        if value is None:
            return None
        return value.strip() or None


class UserPublicResponse(BaseModel):
    """Safe user profile schema (never includes password_hash)."""

    id: int
    full_name: str
    email: str
    institution_name: str | None = None
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    """Response returned on successful login or registration."""

    user: UserPublicResponse
    access_token: str
    token_type: str = "bearer"
