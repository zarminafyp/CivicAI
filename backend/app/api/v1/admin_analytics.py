"""Admin-only read-only dashboard and analytics endpoints."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.core.database import get_db
from app.models.enums import ComplaintStatus, UserRole
from app.models.user import User
from app.schemas.analytics import (
    AIAnalyticsOverviewResponse,
    CategoryAnalyticsResponse,
    ComplaintTrendResponse,
    DashboardOverviewResponse,
    DepartmentAnalyticsResponse,
    DuplicateAnalyticsResponse,
    EscalationAnalyticsResponse,
    FeedbackAnalyticsResponse,
    GeographicComplaintResponse,
    HotspotAnalysisResponse,
    OfficerAnalyticsResponse,
    PriorityAnalyticsResponse,
    ResolutionAnalyticsResponse,
    SLAAnalyticsResponse,
    StatusAnalyticsResponse,
)
from app.services import analytics_service, hotspot_service

router = APIRouter(prefix="/admin/analytics", tags=["Admin Analytics"])


@router.get(
    "/overview",
    response_model=DashboardOverviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: dashboard overview KPIs",
)
def admin_analytics_overview(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DashboardOverviewResponse:
    """Return top-level dashboard KPIs derived from PostgreSQL."""
    return analytics_service.get_dashboard_overview(db, start_date=start_date, end_date=end_date)


@router.get(
    "/complaints/status",
    response_model=StatusAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: status-wise complaint breakdown",
)
def admin_status_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> StatusAnalyticsResponse:
    """Return complaint counts and percentages grouped by ComplaintStatus."""
    return analytics_service.get_status_analytics(db, start_date=start_date, end_date=end_date)


@router.get(
    "/departments",
    response_model=DepartmentAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: department-wise complaint analytics",
)
def admin_department_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DepartmentAnalyticsResponse:
    """Return complaint counts, overdue/escalated metrics, and resolution rates by department."""
    return analytics_service.get_department_analytics(db, start_date=start_date, end_date=end_date)


@router.get(
    "/categories",
    response_model=CategoryAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: category-wise complaint analytics",
)
def admin_category_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> CategoryAnalyticsResponse:
    """Return complaint counts, status distributions, and resolution rates by category."""
    return analytics_service.get_category_analytics(db, start_date=start_date, end_date=end_date)


@router.get(
    "/priorities",
    response_model=PriorityAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: priority distribution and override analytics",
)
def admin_priority_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PriorityAnalyticsResponse:
    """Return final priority distribution, non-null AI priority counts, and override stats."""
    return analytics_service.get_priority_analytics(db, start_date=start_date, end_date=end_date)


@router.get(
    "/sla",
    response_model=SLAAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: SLA compliance and active overdue analytics",
)
def admin_sla_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> SLAAnalyticsResponse:
    """Return historical SLA compliance separated from active overdue workload."""
    return analytics_service.get_sla_analytics(db, start_date=start_date, end_date=end_date)


@router.get(
    "/escalations",
    response_model=EscalationAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: overdue and escalation breakdown",
)
def admin_escalation_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> EscalationAnalyticsResponse:
    """Return historical and active escalation metrics by department and priority."""
    return analytics_service.get_escalation_analytics(db, start_date=start_date, end_date=end_date)


@router.get(
    "/officers",
    response_model=OfficerAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: officer workload and resolution analytics",
)
def admin_officer_analytics(
    department_id: Optional[int] = Query(default=None, gt=0),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> OfficerAnalyticsResponse:
    """Return Officer workload, historical assignments, resolutions, and average durations."""
    return analytics_service.get_officer_analytics(
        db,
        department_id=department_id,
        start_date=start_date,
        end_date=end_date,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/resolutions",
    response_model=ResolutionAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: resolution cycle analytics",
)
def admin_resolution_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> ResolutionAnalyticsResponse:
    """Return resolution counts, average resolution duration, and department/officer/time breakdowns."""
    return analytics_service.get_resolution_analytics(db, start_date=start_date, end_date=end_date)


@router.get(
    "/feedback",
    response_model=FeedbackAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: citizen feedback analytics",
)
def admin_feedback_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> FeedbackAnalyticsResponse:
    """Return feedback rating distribution, averages, and department/officer/time breakdowns."""
    return analytics_service.get_feedback_analytics(db, start_date=start_date, end_date=end_date)


@router.get(
    "/trends",
    response_model=ComplaintTrendResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: complaint submission, resolution, and reopening trends",
)
def admin_complaint_trends(
    interval: str = Query(default="day"),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> ComplaintTrendResponse:
    """Return chronological submitted, resolved, and reopened counts grouped by day/week/month."""
    return analytics_service.get_complaint_trends(
        db,
        interval=interval,
        start_date=start_date,
        end_date=end_date,
    )


@router.get(
    "/locations",
    response_model=GeographicComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: privacy-safe geographic complaint distribution",
)
def admin_geographic_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    precision: Optional[int] = Query(default=None, ge=0, le=4),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=200, ge=1, le=500),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> GeographicComplaintResponse:
    """Return bounded valid GPS points (without citizen PII) and optional rounded grid clusters."""
    return analytics_service.get_geographic_distribution(
        db,
        start_date=start_date,
        end_date=end_date,
        precision=precision,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/hotspots",
    response_model=HotspotAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: DBSCAN geographic complaint hotspot analysis",
)
def admin_hotspot_analytics(
    eps_km: Optional[float] = Query(default=None, gt=0.0, le=100.0),
    min_samples: Optional[int] = Query(default=None, ge=2, le=1000),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    category_id: Optional[int] = Query(default=None, gt=0),
    status_filter: Optional[ComplaintStatus] = Query(default=None, alias="status"),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> HotspotAnalysisResponse:
    """Detect spatial civic complaint hotspots via haversine DBSCAN (no citizen PII)."""
    return hotspot_service.detect_complaint_hotspots(
        db,
        eps_km=eps_km,
        min_samples=min_samples,
        start_date=start_date,
        end_date=end_date,
        category_id=category_id,
        status_filter=status_filter,
    )


@router.get(
    "/ai",
    response_model=AIAnalyticsOverviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: AI model operational status and inference analytics",
)
def admin_ai_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AIAnalyticsOverviewResponse:
    """Return verified runtime configuration and recorded database inference metrics per AI model."""
    return analytics_service.get_ai_operational_analytics(
        db, start_date=start_date, end_date=end_date
    )


@router.get(
    "/duplicates",
    response_model=DuplicateAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: duplicate detection and review analytics",
)
def admin_duplicate_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DuplicateAnalyticsResponse:
    """Return genuine database aggregates across DuplicateMatch and duplicate detection runs."""
    return analytics_service.get_duplicate_analytics(
        db, start_date=start_date, end_date=end_date
    )
