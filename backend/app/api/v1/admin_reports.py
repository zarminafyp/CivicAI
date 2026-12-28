"""Admin feedback oversight and safe complaint report export endpoints."""

import csv
import io
from datetime import date, datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.core.database import get_db
from app.models.enums import ComplaintStatus, PriorityLevel, UserRole
from app.models.user import User
from app.schemas.feedback import PaginatedAdminFeedbackResponse
from app.services import complaint_service, feedback_service

router = APIRouter(prefix="/admin", tags=["Admin Feedback & Reports"])

_EXPORT_MAX_ROWS = 5000


def _sanitize_csv_cell(value: object) -> str:
    """Neutralize spreadsheet formula injection characters in exported CSV text cells."""
    if value is None:
        return ""
    text = str(value)
    if text and text[0] in {"=", "+", "-", "@", "\t", "\r"}:
        return f"'{text}"
    return text


class AdminComplaintReportRow(BaseModel):
    """Privacy-safe operational complaint row for JSON report exports (excludes citizen PII)."""

    tracking_id: str
    title: str
    category_name: Optional[str] = None
    department_code: Optional[str] = None
    department_name: Optional[str] = None
    status: ComplaintStatus
    final_priority: Optional[PriorityLevel] = None
    is_priority_overridden: bool
    is_escalated: bool
    incident_date: Optional[date] = None
    due_at: Optional[datetime] = None
    created_at: datetime
    assigned_officer_name: Optional[str] = None


class AdminComplaintReportResponse(BaseModel):
    """Structured JSON complaint export payload."""

    generated_at: datetime
    total_matching: int
    exported_count: int
    truncated: bool
    items: list[AdminComplaintReportRow]


@router.get(
    "/feedback",
    response_model=PaginatedAdminFeedbackResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list citizen feedback entries across complaints",
)
def admin_list_feedback(
    rating: Optional[int] = Query(default=None, ge=1, le=5),
    min_rating: Optional[int] = Query(default=None, ge=1, le=5),
    max_rating: Optional[int] = Query(default=None, ge=1, le=5),
    department_id: Optional[int] = Query(default=None, gt=0),
    officer_id: Optional[int] = Query(default=None, gt=0),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedAdminFeedbackResponse:
    """List paginated citizen feedback records with rating, department, officer, and date filters."""
    items, total = feedback_service.admin_list_feedback(
        db=db,
        rating=rating,
        min_rating=min_rating,
        max_rating=max_rating,
        department_id=department_id,
        officer_id=officer_id,
        start_date=start_date,
        end_date=end_date,
        skip=skip,
        limit=limit,
    )
    return PaginatedAdminFeedbackResponse(
        items=items,
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/reports/complaints/export",
    status_code=status.HTTP_200_OK,
    summary="Admin: export filtered privacy-safe complaint report (CSV or JSON)",
)
def admin_export_complaints_report(
    export_format: Literal["csv", "json"] = Query(default="csv", alias="format"),
    department_id: Optional[int] = Query(default=None, gt=0),
    status_filter: Optional[ComplaintStatus] = Query(default=None, alias="status"),
    category_id: Optional[int] = Query(default=None, gt=0),
    priority: Optional[PriorityLevel] = Query(default=None),
    is_escalated: Optional[bool] = Query(default=None),
    assigned_officer_id: Optional[int] = Query(default=None, gt=0),
    search: Optional[str] = Query(default=None, max_length=200),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Export filtered complaint operational records without exposing citizen personal info."""
    items, total = complaint_service.admin_list_complaints(
        db=db,
        department_id=department_id,
        status_filter=status_filter,
        category_id=category_id,
        search=search,
        priority=priority,
        is_escalated=is_escalated,
        assigned_officer_id=assigned_officer_id,
        start_date=start_date,
        end_date=end_date,
        skip=0,
        limit=_EXPORT_MAX_ROWS,
    )

    if export_format == "json":
        report_rows = [
            AdminComplaintReportRow(
                tracking_id=c.tracking_id,
                title=c.title,
                category_name=c.category.name if c.category else None,
                department_code=c.department.code if c.department else None,
                department_name=c.department.name if c.department else None,
                status=c.status,
                final_priority=c.final_priority,
                is_priority_overridden=c.is_priority_overridden,
                is_escalated=c.is_escalated,
                incident_date=c.incident_date,
                due_at=c.due_at,
                created_at=c.created_at,
                assigned_officer_name=c.assigned_officer.full_name if c.assigned_officer else None,
            )
            for c in items
        ]
        return AdminComplaintReportResponse(
            generated_at=datetime.now(timezone.utc),
            total_matching=total,
            exported_count=len(report_rows),
            truncated=total > _EXPORT_MAX_ROWS,
            items=report_rows,
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "tracking_id",
            "title",
            "category",
            "department_code",
            "department_name",
            "status",
            "priority",
            "is_priority_overridden",
            "is_escalated",
            "incident_date",
            "due_at",
            "created_at",
            "assigned_officer",
        ]
    )
    for c in items:
        writer.writerow(
            [
                _sanitize_csv_cell(c.tracking_id),
                _sanitize_csv_cell(c.title),
                _sanitize_csv_cell(c.category.name if c.category else ""),
                _sanitize_csv_cell(c.department.code if c.department else ""),
                _sanitize_csv_cell(c.department.name if c.department else ""),
                _sanitize_csv_cell(c.status.value),
                _sanitize_csv_cell(c.final_priority.value if c.final_priority else ""),
                str(c.is_priority_overridden),
                str(c.is_escalated),
                c.incident_date.isoformat() if c.incident_date else "",
                c.due_at.isoformat() if c.due_at else "",
                c.created_at.isoformat(),
                _sanitize_csv_cell(c.assigned_officer.full_name if c.assigned_officer else ""),
            ]
        )

    csv_bytes = buf.getvalue().encode("utf-8")
    return StreamingResponse(
        iter([csv_bytes]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="scms_complaints_report.csv"',
            "X-Content-Type-Options": "nosniff",
        },
    )
