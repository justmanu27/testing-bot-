from typing import Any, Callable

from sqlmodel import Session, SQLModel, create_engine

from src.settings import settings


def _create_engine():
    """Create the database engine with appropriate settings for the database type."""
    db_uri = settings.database_uri
    
    # SQLite doesn't support connection pooling options
    if db_uri and db_uri.startswith("sqlite"):
        return create_engine(
            db_uri,
            connect_args={"check_same_thread": False},
            echo=False,
        )
    
    # PostgreSQL and other databases can use connection pooling
    return create_engine(
        db_uri,
        pool_size=3,
        max_overflow=75,
        pool_timeout=60,
        pool_recycle=300,
        pool_pre_ping=True,
    )


engine = _create_engine()


def create_all() -> None:
    SQLModel.metadata.create_all(engine)


def drop_all() -> None:
    SQLModel.metadata.drop_all(engine)


def with_db_session(fn: Callable) -> Callable:
    def db_session_wrapper(*args: Any, **kwargs: Any) -> Any:
        # If db_session is already provided in kwargs, use it
        if "db_session" in kwargs:
            return fn(*args, **kwargs)

        # Otherwise create a new session and add it as a kwarg
        with Session(engine) as session:
            kwargs["db_session"] = session
            return fn(*args, **kwargs)

    return db_session_wrapper
