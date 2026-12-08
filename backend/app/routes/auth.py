"""Authentication and profile endpoints using Argon2, JWT, and HttpOnly cookies."""

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    UserLoginRequest,
    UserPublicResponse,
    UserRegisterRequest,
    UserUpdateRequest,
)
from app.utils.security import (
    CSRF_COOKIE_NAME,
    auth_rate_limiter,
    create_access_token,
    generate_csrf_token,
    get_client_ip,
    get_current_user,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _set_auth_cookies(response: Response, token: str) -> None:
    """Attach HttpOnly JWT cookie and CSRF double-submit cookie with configurable HTTPS flags."""
    max_age = settings.JWT_EXPIRE_MINUTES * 60
    samesite = settings.COOKIE_SAMESITE if settings.COOKIE_SAMESITE in ("lax", "strict", "none") else "lax"
    secure_flag = bool(settings.COOKIE_SECURE or samesite == "none")
    response.set_cookie(
        key=settings.AUTH_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite=samesite,
        secure=secure_flag,
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=generate_csrf_token(),
        httponly=False,
        samesite=samesite,
        secure=secure_flag,
        max_age=max_age,
        path="/",
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: UserRegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Register a new standard user account (never allows public admin creation)."""
    auth_rate_limiter.check(
        f"register:{get_client_ip(request)}",
        settings.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
        settings.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    )
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        full_name=payload.full_name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        institution_name=payload.institution_name,
        role="user",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user_id=user.id, role=user.role)
    _set_auth_cookies(response, token)
    return AuthResponse(
        user=UserPublicResponse.model_validate(user),
        access_token=token,
    )


@router.post("/login", response_model=AuthResponse)
def login(
    payload: UserLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Authenticate an existing user with email and Argon2-verified password."""
    auth_rate_limiter.check(
        f"login:{get_client_ip(request)}",
        settings.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
        settings.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    )
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    token = create_access_token(user_id=user.id, role=user.role)
    _set_auth_cookies(response, token)
    return AuthResponse(
        user=UserPublicResponse.model_validate(user),
        access_token=token,
    )


@router.post("/logout")
def logout(response: Response):
    """Clear authentication and CSRF cookies."""
    samesite = settings.COOKIE_SAMESITE if settings.COOKIE_SAMESITE in ("lax", "strict", "none") else "lax"
    secure_flag = bool(settings.COOKIE_SECURE or samesite == "none")
    response.delete_cookie(key=settings.AUTH_COOKIE_NAME, path="/", samesite=samesite, secure=secure_flag)
    response.delete_cookie(key=CSRF_COOKIE_NAME, path="/", samesite=samesite, secure=secure_flag)
    return {"message": "Signed out successfully."}


@router.get("/me", response_model=UserPublicResponse)
def get_me(current_user: User = Depends(get_current_user)):
    """Return the authenticated user's safe profile."""
    return UserPublicResponse.model_validate(current_user)


@router.patch("/me", response_model=UserPublicResponse)
def update_me(
    payload: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update permitted profile fields for the authenticated user (role cannot be changed)."""
    if payload.full_name is not None:
        current_user.full_name = payload.full_name
    if payload.institution_name is not None:
        current_user.institution_name = payload.institution_name

    db.commit()
    db.refresh(current_user)
    return UserPublicResponse.model_validate(current_user)
