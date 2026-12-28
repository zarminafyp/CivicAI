"""Business logic for complaint submission, tracking IDs, routing, and role-scoped retrieval."""

import logging
import re
import secrets
from datetime import date, datetime, timezone
from typing import Optional

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.exceptions import AppException, ForbiddenException, NotFoundException
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.enums import ComplaintActionType, ComplaintStatus, PriorityLevel
from app.models.user import User
from app.schemas.complaint import ComplaintCreateRequest
from app.services import (
    ai_duplicate_service,
    ai_text_service,
    analytics_service,
    notification_service,
    routing_service,
    sla_service,
)

logger = logging.getLogger(__name__)
_TRACKING_ID_PATTERN = re.compile(r"^SCMS-\d{4}-[0-9A-F]{8}$")


def generate_tracking_id(now: Optional[datetime] = None) -> str:
    """Generate an unpredictable, human-readable tracking ID (e.g., SCMS-2026-A3F91C0B)."""
    year = (now or datetime.now(timezone.utc)).year
    token = secrets.token_hex(4).upper()
    return f"SCMS-{year}-{token}"


def _complaint_detail_options() -> tuple:
    """Common eager-loading options for ComplaintResponse serialization."""
    return (
        joinedload(Complaint.category),
        joinedload(Complaint.department),
        joinedload(Complaint.assigned_officer),
        joinedload(Complaint.images),
        selectinload(Complaint.ai_analyses),
    )


def create_complaint(
    db: Session,
    citizen: User,
    payload: ComplaintCreateRequest,
) -> Complaint:
    """Create a citizen complaint with SLA deadline, default priority, routing, and history."""
    category, department = routing_service.resolve_default_department_for_category(
        db, payload.category_id
    )
    created_at_utc = datetime.now(timezone.utc)
    due_at_utc = sla_service.calculate_sla_due_at(
        created_at_utc, category.default_sla_hours
    )

    max_attempts = 5
    complaint: Optional[Complaint] = None

    for attempt in range(max_attempts):
        tracking_id = generate_tracking_id(created_at_utc)
        complaint = Complaint(
            tracking_id=tracking_id,
            citizen_id=citizen.id,
            category_id=category.id,
            department_id=department.id,
            assigned_officer_id=None,
            title=payload.title,
            description=payload.description,
            latitude=payload.latitude,
            longitude=payload.longitude,
            address_text=payload.address_text,
            incident_date=payload.incident_date,
            status=ComplaintStatus.SUBMITTED,
            ai_suggested_priority=None,
            final_priority=sla_service.DEFAULT_COMPLAINT_PRIORITY,
            is_priority_overridden=False,
            due_at=due_at_utc,
            created_at=created_at_utc,
        )

        try:
            db.add(complaint)
            db.flush()

            initial_history = ComplaintHistory(
                complaint_id=complaint.id,
                actor_id=citizen.id,
                action_type=ComplaintActionType.CREATED,
                old_value=None,
                new_value=ComplaintStatus.SUBMITTED.value,
                remarks="Complaint submitted by citizen.",
            )
            db.add(initial_history)

            routing_service.record_initial_department_routing(
                db=db,
                complaint=complaint,
                category=category,
                department=department,
            )

            notification_service.create_notification(
                db=db,
                user_id=citizen.id,
                complaint_id=complaint.id,
                title="Complaint Submitted",
                message=(
                    f"Your complaint {complaint.tracking_id} has been submitted and "
                    f"routed to {department.name}."
                ),
                notification_type="complaint_submitted",
                event_key=f"complaint_submitted:{complaint.id}",
            )
            admin_ids = notification_service.get_active_admin_ids(db)
            notification_service.notify_users(
                db=db,
                user_ids=admin_ids,
                complaint_id=complaint.id,
                title="New Complaint Submitted",
                message=(
                    f"New complaint {complaint.tracking_id} ({category.name}) was "
                    f"submitted and routed to {department.code}."
                ),
                notification_type="admin_new_complaint",
                event_key_prefix=f"admin_new_complaint:{complaint.id}",
            )

            db.commit()
            break
        except IntegrityError as exc:
            db.rollback()
            if attempt == max_attempts - 1:
                logger.error(
                    "Failed to generate a unique tracking ID after %d attempts", max_attempts
                )
                raise AppException("Unable to generate a unique complaint tracking ID.") from exc
        except Exception:
            db.rollback()
            raise

    assert complaint is not None
    complaint_id = complaint.id
    ai_text_service.analyze_and_record_complaint(db=db, complaint=complaint)
    ai_duplicate_service.detect_and_record_duplicates(db=db, complaint=complaint)
    logger.info(
        "Complaint created and routed (id=%s, tracking_id=%s, department=%s, citizen_id=%s)",
        complaint_id,
        complaint.tracking_id,
        department.code,
        citizen.id,
    )
    return get_citizen_complaint_by_id(db, complaint_id, citizen.id)


def list_citizen_complaints(
    db: Session,
    citizen_id: int,
    status_filter: Optional[ComplaintStatus] = None,
    category_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 20,
) -> tuple[list[Complaint], int]:
    """List complaints submitted by the authenticated citizen with pagination and filters."""
    base_stmt = select(Complaint).where(Complaint.citizen_id == citizen_id)

    if status_filter is not None:
        base_stmt = base_stmt.where(Complaint.status == status_filter)

    if category_id is not None:
        base_stmt = base_stmt.where(Complaint.category_id == category_id)

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        base_stmt.options(*_complaint_detail_options())
        .order_by(Complaint.created_at.desc(), Complaint.id.desc())
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).unique().all())
    return items, total


def get_citizen_complaint_by_id(
    db: Session,
    complaint_id: int,
    citizen_id: int,
) -> Complaint:
    """Retrieve a complaint only if it belongs to the requesting citizen; else 404."""
    stmt = (
        select(Complaint)
        .options(*_complaint_detail_options())
        .where(
            Complaint.id == complaint_id,
            Complaint.citizen_id == citizen_id,
        )
    )
    complaint = db.scalar(stmt)
    if complaint is None:
        raise NotFoundException("Complaint not found.")
    return complaint


def get_citizen_complaint_by_tracking_id(
    db: Session,
    tracking_id: str,
    citizen_id: int,
) -> Complaint:
    """Validate tracking ID format and retrieve complaint only if owned by citizen_id."""
    normalized = tracking_id.strip().upper()
    if not _TRACKING_ID_PATTERN.match(normalized):
        raise AppException(
            "Invalid tracking ID format. Expected format: SCMS-YYYY-XXXXXXXX.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="VALIDATION_ERROR",
        )

    stmt = (
        select(Complaint)
        .options(*_complaint_detail_options())
        .where(
            Complaint.tracking_id == normalized,
            Complaint.citizen_id == citizen_id,
        )
    )
    complaint = db.scalar(stmt)
    if complaint is None:
        raise NotFoundException("Complaint not found.")
    return complaint


def list_department_complaints_for_officer(
    db: Session,
    officer: User,
    status_filter: Optional[ComplaintStatus] = None,
    category_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 20,
) -> tuple[list[Complaint], int]:
    """List complaints routed to the authenticated officer's assigned department."""
    if officer.department_id is None:
        raise ForbiddenException("Officer account is not assigned to any department.")

    base_stmt = select(Complaint).where(Complaint.department_id == officer.department_id)

    if status_filter is not None:
        base_stmt = base_stmt.where(Complaint.status == status_filter)

    if category_id is not None:
        base_stmt = base_stmt.where(Complaint.category_id == category_id)

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        base_stmt.options(*_complaint_detail_options())
        .order_by(Complaint.created_at.desc(), Complaint.id.desc())
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).unique().all())
    return items, total


def get_department_complaint_for_officer(
    db: Session,
    complaint_id: int,
    officer: User,
) -> Complaint:
    """Retrieve a complaint for an officer only if it belongs to their assigned department."""
    if officer.department_id is None:
        raise ForbiddenException("Officer account is not assigned to any department.")

    stmt = (
        select(Complaint)
        .options(*_complaint_detail_options())
        .where(Complaint.id == complaint_id)
    )
    complaint = db.scalar(stmt)
    if complaint is None:
        raise NotFoundException("Complaint not found.")
    if complaint.department_id != officer.department_id:
        raise ForbiddenException("You can only access complaints assigned to your department.")
    return complaint


def admin_list_complaints(
    db: Session,
    department_id: Optional[int] = None,
    status_filter: Optional[ComplaintStatus] = None,
    category_id: Optional[int] = None,
    search: Optional[str] = None,
    priority: Optional[PriorityLevel] = None,
    is_escalated: Optional[bool] = None,
    assigned_officer_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    skip: int = 0,
    limit: int = 20,
) -> tuple[list[Complaint], int]:
    """List complaints across all departments with validated operational filters."""
    start_dt, end_dt = analytics_service._normalize_date_range(start_date, end_date)
    base_stmt = select(Complaint)

    if department_id is not None:
        base_stmt = base_stmt.where(Complaint.department_id == department_id)
    if status_filter is not None:
        base_stmt = base_stmt.where(Complaint.status == status_filter)
    if category_id is not None:
        base_stmt = base_stmt.where(Complaint.category_id == category_id)
    if priority is not None:
        base_stmt = base_stmt.where(Complaint.final_priority == priority)
    if is_escalated is not None:
        base_stmt = base_stmt.where(Complaint.is_escalated.is_(is_escalated))
    if assigned_officer_id is not None:
        base_stmt = base_stmt.where(Complaint.assigned_officer_id == assigned_officer_id)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        base_stmt = base_stmt.where(
            or_(
                Complaint.tracking_id.ilike(pattern),
                Complaint.title.ilike(pattern),
            )
        )
    dt_bounds = analytics_service._apply_dt_bounds(Complaint.created_at, start_dt, end_dt)
    if dt_bounds:
        base_stmt = base_stmt.where(*dt_bounds)

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        base_stmt.options(*_complaint_detail_options())
        .order_by(Complaint.created_at.desc(), Complaint.id.desc())
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).unique().all())
    return items, total


def admin_get_complaint_by_id(db: Session, complaint_id: int) -> Complaint:
    """Retrieve any complaint by ID for Admin oversight."""
    stmt = (
        select(Complaint)
        .options(*_complaint_detail_options())
        .where(Complaint.id == complaint_id)
    )
    complaint = db.scalar(stmt)
    if complaint is None:
        raise NotFoundException("Complaint not found.")
    return complaint


def list_assigned_complaints_for_officer(
    db: Session,
    officer: User,
    status_filter: Optional[ComplaintStatus] = None,
    category_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 20,
) -> tuple[list[Complaint], int]:
    """List complaints specifically assigned to the authenticated officer within their department."""
    if officer.department_id is None:
        raise ForbiddenException("Officer account is not assigned to any department.")

    base_stmt = select(Complaint).where(
        Complaint.assigned_officer_id == officer.id,
        Complaint.department_id == officer.department_id,
    )

    if status_filter is not None:
        base_stmt = base_stmt.where(Complaint.status == status_filter)
    if category_id is not None:
        base_stmt = base_stmt.where(Complaint.category_id == category_id)

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        base_stmt.options(*_complaint_detail_options())
        .order_by(Complaint.created_at.desc(), Complaint.id.desc())
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).unique().all())
    return items, total


def get_assigned_complaint_for_officer(
    db: Session,
    complaint_id: int,
    officer: User,
) -> Complaint:
    """Retrieve a complaint only if assigned to the requesting officer in their department."""
    complaint = get_department_complaint_for_officer(db, complaint_id, officer)
    if complaint.assigned_officer_id != officer.id:
        raise ForbiddenException("This complaint is not assigned to you.")
    return complaint


def get_citizen_complaint_history(
    db: Session,
    complaint_id: int,
    citizen_id: int,
) -> list[ComplaintHistory]:
    """Return chronological status/routing history for a complaint owned by citizen_id."""
    get_citizen_complaint_by_id(db, complaint_id, citizen_id)
    stmt = (
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == complaint_id)
        .order_by(ComplaintHistory.created_at.asc(), ComplaintHistory.id.asc())
    )
    return list(db.scalars(stmt).all())


def get_department_complaint_history_for_officer(
    db: Session,
    complaint_id: int,
    officer: User,
) -> list[ComplaintHistory]:
    """Return chronological history for a complaint within the officer's department."""
    get_department_complaint_for_officer(db, complaint_id, officer)
    stmt = (
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == complaint_id)
        .order_by(ComplaintHistory.created_at.asc(), ComplaintHistory.id.asc())
    )
    return list(db.scalars(stmt).all())


def admin_get_complaint_history(
    db: Session,
    complaint_id: int,
) -> list[ComplaintHistory]:
    """Return chronological history for any complaint; Admin oversight."""
    admin_get_complaint_by_id(db, complaint_id)
    stmt = (
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == complaint_id)
        .order_by(ComplaintHistory.created_at.asc(), ComplaintHistory.id.asc())
    )
    return list(db.scalars(stmt).all())
