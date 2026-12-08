"""SQLAlchemy database configuration, session management, safe migrations, and health check."""

from collections.abc import Generator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from app.config import settings

_is_sqlite = settings.DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if _is_sqlite else {}

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=not _is_sqlite,
)

if _is_sqlite:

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
    """Safely add new columns to an existing SQLite or PostgreSQL table without losing data."""
    inspector = inspect(target_engine)
    if not inspector.has_table(table_name):
        return
    existing = {col["name"] for col in inspector.get_columns(table_name)}
    is_postgres = target_engine.dialect.name == "postgresql"
    with target_engine.begin() as conn:
        for col_name, col_type in column_ddls.items():
            if col_name not in existing:
                ddl_type = "TIMESTAMP WITH TIME ZONE" if is_postgres and col_type.upper() == "DATETIME" else col_type
                conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {ddl_type}"))


def init_db(target_engine=None) -> None:
    """Initialize all database tables and apply safe additive migrations."""
    import app.models  # noqa: F401

    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    _ensure_table_columns(
        eng,
        "lost_items",
        {
            "latitude": "FLOAT",
            "longitude": "FLOAT",
        },
    )
    _ensure_table_columns(
        eng,
        "found_items",
        {
            "latitude": "FLOAT",
            "longitude": "FLOAT",
        },
    )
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
    _ensure_table_columns(
        eng,
        "verification_challenges",
        {
            "challenge_id": "VARCHAR(64)",
            "claim_id": "INTEGER",
            "submitted_answers_json": "TEXT",
            "last_evaluation_json": "TEXT",
            "last_score": "FLOAT",
        },
    )
    _ensure_table_columns(
        eng,
        "recovery_tokens",
        {
            "claim_id": "INTEGER",
            "found_item_id": "INTEGER",
            "token_prefix": "VARCHAR(16)",
            "revoked_at": "DATETIME",
            "revoked_reason": "VARCHAR(160)",
            "confirmed_by": "INTEGER",
        },
    )
    with eng.begin() as conn:
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_vc_challenge_id ON verification_challenges(challenge_id) WHERE challenge_id IS NOT NULL"
            )
        )
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_active_claim_per_claimant_match "
                "ON ownership_claims(claimant_id, match_id) "
                "WHERE claim_status NOT IN ('rejected', 'cancelled', 'expired', 'recovered')"
            )
        )
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_single_approved_claim_per_found_item "
                "ON ownership_claims(found_item_id) "
                "WHERE claim_status IN ('approved', 'recovery_ready', 'recovered')"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_matches_lost_score ON matches(lost_item_id, overall_score)"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_matches_found_score ON matches(found_item_id, overall_score)"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created "
                "ON notifications(user_id, is_read, created_at)"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_agent_logs_inv_id ON agent_logs(investigation_id, id)"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_investigations_status_created "
                "ON investigations(investigation_status, created_at)"
            )
        )


def check_db_connection() -> bool:
    """Verify live database connectivity using a lightweight query."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except SQLAlchemyError:
        return False
