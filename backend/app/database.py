"""SQLAlchemy database configuration, session management, safe migrations, and health check."""

from typing import Generator
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session

from app.config import settings

connect_args = (
    {"check_same_thread": False}
    if settings.DATABASE_URL.startswith("sqlite")
    else {}
)

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)

if settings.DATABASE_URL.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and ensure cleanup."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_table_columns(target_engine, table_name: str, column_ddls: dict[str, str]) -> None:
    """Safely add new columns to an existing SQLite table without losing data."""
    with target_engine.begin() as conn:
        existing = {
            row[1]
            for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
        }
        for col_name, col_type in column_ddls.items():
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_type}"))


def init_db(target_engine=None) -> None:
    """Initialize all database tables and apply safe additive migrations."""
    import app.models  # noqa: F401

    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    _ensure_table_columns(
        eng,
        "matches",
        {
            "available_evidence": "TEXT",
            "missing_evidence": "TEXT",
            "matching_evidence": "TEXT",
            "conflicting_evidence": "TEXT",
            "match_classification": "VARCHAR(60)",
            "analysis_model": "VARCHAR(80)",
            "scoring_version": "VARCHAR(40)",
            "investigation_id": "VARCHAR(64)",
        },
    )


def check_db_connection() -> bool:
    """Verify live database connectivity using a lightweight query."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
