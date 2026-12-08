"""Secure local CLI for administrator provisioning (no hardcoded default credentials)."""

import argparse
import getpass
import sys

from sqlalchemy.exc import SQLAlchemyError

from app.database import SessionLocal, init_db
from app.models.user import User
from app.utils.security import hash_password


def create_admin(full_name: str, email: str, password: str) -> None:
    """Create a new administrator account or fail if email already exists."""
    init_db()
    normalized_email = email.strip().lower()
    if len(password) < 8:
        raise ValueError("Administrator password must be at least 8 characters.")

    with SessionLocal() as db:
        existing = db.query(User).filter(User.email == normalized_email).first()
        if existing:
            raise ValueError(f"User with email '{normalized_email}' already exists. Use promote-admin instead.")

        admin_user = User(
            full_name=full_name.strip(),
            email=normalized_email,
            password_hash=hash_password(password),
            role="admin",
            is_active=True,
        )
        db.add(admin_user)
        db.commit()
        db.refresh(admin_user)
        print(f"Created admin user id={admin_user.id} email={admin_user.email}")


def promote_admin(email: str) -> None:
    """Promote an existing user account to administrator role."""
    init_db()
    normalized_email = email.strip().lower()
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == normalized_email).first()
        if not user:
            raise ValueError(f"No user found with email '{normalized_email}'.")
        user.role = "admin"
        db.commit()
        print(f"Promoted user id={user.id} email={user.email} to role=admin")


def main() -> int:
    """Parse CLI arguments and execute administrative user provisioning."""
    parser = argparse.ArgumentParser(description="Findora AI Admin Management CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    create_parser = subparsers.add_parser("create-admin", help="Create a new admin user")
    create_parser.add_argument("--full-name", required=True, help="Admin full name")
    create_parser.add_argument("--email", required=True, help="Admin email address")
    create_parser.add_argument("--password", required=False, help="Admin password (prompted if omitted)")

    promote_parser = subparsers.add_parser("promote-admin", help="Promote an existing user to admin")
    promote_parser.add_argument("--email", required=True, help="Existing user email address")

    args = parser.parse_args()
    try:
        if args.command == "create-admin":
            password = args.password or getpass.getpass("Admin password (min 8 chars): ")
            create_admin(args.full_name, args.email, password)
        elif args.command == "promote-admin":
            promote_admin(args.email)
        return 0
    except (ValueError, SQLAlchemyError, RuntimeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
