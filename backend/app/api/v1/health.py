"""Health check endpoint for liveness and database readiness monitoring."""

from fastapi import APIRouter

from app.core.config import settings
from app.core.database import check_database_connection
from app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Health check")
def health_check() -> HealthResponse:
    """Return service status and current PostgreSQL connectivity status."""
    _is_connected, db_status = check_database_connection()
    return HealthResponse(
        status="ok",
        app_name=settings.APP_NAME,
        version=settings.APP_VERSION,
        environment=settings.ENVIRONMENT,
        database=db_status,
    )
