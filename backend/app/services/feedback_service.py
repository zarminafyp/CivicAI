"""Business logic for citizen feedback on resolved complaints."""

import logging
from datetime import date
from typing import Optional

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.core.exceptions import AppException, ConflictException, NotFoundException
from app.models.complaint import Complaint
from app.models.department import Department
from app.models.enums import ComplaintStatus
from app.models.feedback import Feedback
from app.models.resolution import Resolution
from app.models.user import User
from app.schemas.feedback import AdminFeedbackResponse, FeedbackCreateRequest
from app.services import analytics_service, notification_service

logger = logging.getLogger(__name__)


def submit_feedback(
    db: Session,
    complaint_id: int,
    citizen: User,
    payload: FeedbackCreateRequest,
) -> Feedback:
    """Allow the complaint-owning citizen to rate the latest resolution once."""
    complaint = db.scalar(
        select(Complaint)
        .where(
            Complaint.id == complaint_id,
            Complaint.citizen_id == citizen.id,
        )
        .with_for_update()
    )
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    if complaint.status not in {ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED}:
        raise AppException(
            "Feedback can only be submitted after a complaint has been resolved."
        )

    latest_resolution = db.scalar(
        select(Resolution)
        .where(Resolution.complaint_id == complaint.id)
        .order_by(Resolution.resolved_at.desc(), Resolution.id.desc())
    )
    if latest_resolution is None:
        raise AppException("Cannot submit feedback because no resolution record exists.")

    existing_feedback = db.scalar(
        select(Feedback).where(Feedback.resolution_id == latest_resolution.id)
    )
    if existing_feedback is not None:
        raise ConflictException("Feedback has already been submitted for this resolution.")

    feedback = Feedback(
        complaint_id=complaint.id,
        resolution_id=latest_resolution.id,
        citizen_id=citizen.id,
        rating=payload.rating,
        comments=payload.comments,
    )

    try:
        db.add(feedback)
        db.flush()

        responsible_officer_id = latest_resolution.officer_id or complaint.assigned_officer_id
        if responsible_officer_id is not None:
            notification_service.create_notification(
                db=db,
                user_id=responsible_officer_id,
                complaint_id=complaint.id,
                title="Citizen Feedback Received",
                message=(
                    f"Citizen submitted feedback (rating {payload.rating}/5) for "
                    f"complaint {complaint.tracking_id}."
                ),
                notification_type="feedback_submitted",
                event_key=f"feedback:{feedback.id}",
            )

        db.commit()
        db.refresh(feedback)
    except IntegrityError as exc:
        db.rollback()
        raise ConflictException("Feedback has already been submitted for this resolution.") from exc

    logger.info(
        "Feedback id=%s submitted for complaint_id=%s resolution_id=%s by citizen_id=%s",
        feedback.id,
        complaint.id,
        latest_resolution.id,
        citizen.id,
    )
    return feedback


def list_feedback_for_citizen_complaint(
    db: Session,
    complaint_id: int,
    citizen_id: int,
) -> list[Feedback]:
    """List chronological feedback entries for a complaint owned by the citizen."""
    complaint = db.scalar(
        select(Complaint.id).where(
            Complaint.id == complaint_id,
            Complaint.citizen_id == citizen_id,
        )
    )
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    stmt = (
        select(Feedback)
        .where(
            Feedback.complaint_id == complaint_id,
            Feedback.citizen_id == citizen_id,
        )
        .order_by(Feedback.created_at.asc(), Feedback.id.asc())
    )
    return list(db.scalars(stmt).all())


def _build_admin_feedback_query(
    complaint_id: Optional[int] = None,
    rating: Optional[int] = None,
    min_rating: Optional[int] = None,
    max_rating: Optional[int] = None,
    department_id: Optional[int] = None,
    officer_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
):
    """Build reusable Admin feedback query with validated filters."""
    if min_rating is not None and max_rating is not None and min_rating > max_rating:
        raise AppException(
            "min_rating cannot be greater than max_rating.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="VALIDATION_ERROR",
        )
    start_dt, end_dt = analytics_service._normalize_date_range(start_date, end_date)
    officer_alias = aliased(User)

    stmt = (
        select(
            Feedback,
            Complaint.tracking_id,
            Complaint.department_id,
            Department.name.label("department_name"),
            Resolution.officer_id.label("res_officer_id"),
            officer_alias.full_name.label("officer_name"),
        )
        .join(Complaint, Feedback.complaint_id == Complaint.id)
        .outerjoin(Department, Complaint.department_id == Department.id)
        .outerjoin(Resolution, Feedback.resolution_id == Resolution.id)
        .outerjoin(officer_alias, Resolution.officer_id == officer_alias.id)
    )

    if complaint_id is not None:
        stmt = stmt.where(Feedback.complaint_id == complaint_id)
    if rating is not None:
        stmt = stmt.where(Feedback.rating == rating)
    if min_rating is not None:
        stmt = stmt.where(Feedback.rating >= min_rating)
    if max_rating is not None:
        stmt = stmt.where(Feedback.rating <= max_rating)
    if department_id is not None:
        stmt = stmt.where(Complaint.department_id == department_id)
    if officer_id is not None:
        stmt = stmt.where(Resolution.officer_id == officer_id)
    dt_bounds = analytics_service._apply_dt_bounds(Feedback.created_at, start_dt, end_dt)
    if dt_bounds:
        stmt = stmt.where(*dt_bounds)
    return stmt


def _serialize_admin_feedback_rows(rows) -> list[AdminFeedbackResponse]:
    """Map joined Feedback rows into privacy-safe AdminFeedbackResponse objects."""
    return [
        AdminFeedbackResponse(
            id=fb.id,
            complaint_id=fb.complaint_id,
            tracking_id=tracking_id,
            department_id=dept_id,
            department_name=dept_name,
            resolution_id=fb.resolution_id,
            officer_id=officer_id,
            officer_name=officer_name,
            citizen_id=fb.citizen_id,
            rating=fb.rating,
            comments=fb.comments,
            created_at=fb.created_at,
        )
        for fb, tracking_id, dept_id, dept_name, officer_id, officer_name in rows
    ]


def admin_list_feedback(
    db: Session,
    rating: Optional[int] = None,
    min_rating: Optional[int] = None,
    max_rating: Optional[int] = None,
    department_id: Optional[int] = None,
    officer_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    skip: int = 0,
    limit: int = 20,
) -> tuple[list[AdminFeedbackResponse], int]:
    """List paginated citizen feedback entries across all complaints for Admin oversight."""
    stmt = _build_admin_feedback_query(
        rating=rating,
        min_rating=min_rating,
        max_rating=max_rating,
        department_id=department_id,
        officer_id=officer_id,
        start_date=start_date,
        end_date=end_date,
    )
    total = int(
        db.scalar(select(func.count()).select_from(stmt.with_only_columns(Feedback.id).subquery()))
        or 0
    )
    rows = db.execute(
        stmt.order_by(Feedback.created_at.desc(), Feedback.id.desc())
        .offset(skip)
        .limit(limit)
    ).all()
    return _serialize_admin_feedback_rows(rows), total


def admin_list_feedback_for_complaint(
    db: Session,
    complaint_id: int,
) -> list[AdminFeedbackResponse]:
    """Return chronological feedback entries for any complaint; 404 if complaint missing."""
    exists = db.scalar(select(Complaint.id).where(Complaint.id == complaint_id))
    if exists is None:
        raise NotFoundException("Complaint not found.")

    stmt = _build_admin_feedback_query(complaint_id=complaint_id)
    rows = db.execute(
        stmt.order_by(Feedback.created_at.asc(), Feedback.id.asc())
    ).all()
    return _serialize_admin_feedback_rows(rows)
