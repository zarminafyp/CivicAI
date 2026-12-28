"""Business logic for formal complaint resolution submission and retrieval."""

import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppException, ConflictException, ForbiddenException, NotFoundException
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.enums import ComplaintActionType, ComplaintStatus, UserRole
from app.models.resolution import Resolution
from app.models.user import User
from app.schemas.resolution import ResolutionCreateRequest
from app.services import notification_service
from app.services.workflow_service import ALLOWED_STATUS_TRANSITIONS

logger = logging.getLogger(__name__)


def submit_resolution(
    db: Session,
    complaint_id: int,
    officer: User,
    payload: ResolutionCreateRequest,
) -> Resolution:
    """Atomically create a Resolution record, transition status to RESOLVED, and log history."""
    if officer.role != UserRole.OFFICER:
        raise ForbiddenException("Only assigned officers can submit a complaint resolution.")

    complaint = db.scalar(
        select(Complaint)
        .where(Complaint.id == complaint_id)
        .with_for_update()
    )
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    if officer.department_id is None or complaint.department_id != officer.department_id:
        raise ForbiddenException(
            "You can only resolve complaints belonging to your assigned department."
        )
    if complaint.assigned_officer_id != officer.id:
        raise ForbiddenException(
            "Only the officer assigned to this complaint can submit a resolution."
        )

    current_status = complaint.status
    if current_status == ComplaintStatus.RESOLVED:
        raise ConflictException("This complaint already has an active resolution.")

    allowed_targets = ALLOWED_STATUS_TRANSITIONS.get(current_status, set())
    if ComplaintStatus.RESOLVED not in allowed_targets:
        raise AppException(
            f"Complaint in '{current_status.value}' status cannot be resolved."
        )

    now = datetime.now(timezone.utc)
    resolution = Resolution(
        complaint_id=complaint.id,
        officer_id=officer.id,
        resolution_notes=payload.resolution_notes,
        action_taken=payload.action_taken,
        resolved_at=now,
    )

    try:
        db.add(resolution)
        db.flush()

        complaint.status = ComplaintStatus.RESOLVED
        db.add(complaint)

        history_entry = ComplaintHistory(
            complaint_id=complaint.id,
            actor_id=officer.id,
            action_type=ComplaintActionType.RESOLVED,
            old_value=current_status.value,
            new_value=ComplaintStatus.RESOLVED.value,
            remarks=payload.action_taken,
        )
        db.add(history_entry)

        notification_service.create_notification(
            db=db,
            user_id=complaint.citizen_id,
            complaint_id=complaint.id,
            title="Complaint Resolved",
            message=(
                f"A resolution has been submitted for your complaint {complaint.tracking_id}."
            ),
            notification_type="complaint_resolved",
            event_key=f"resolved:{resolution.id}",
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info(
        "Resolution id=%s submitted for complaint_id=%s by officer_id=%s",
        resolution.id,
        complaint.id,
        officer.id,
    )
    return get_resolution_by_id(db, resolution.id)


def get_resolution_by_id(db: Session, resolution_id: int) -> Resolution:
    """Fetch a Resolution with officer summary and evidence images."""
    stmt = (
        select(Resolution)
        .options(
            joinedload(Resolution.officer),
            joinedload(Resolution.evidence_images),
        )
        .where(Resolution.id == resolution_id)
    )
    resolution = db.scalar(stmt)
    if resolution is None:
        raise NotFoundException("Resolution not found.")
    return resolution


def list_resolutions_for_complaint(
    db: Session,
    complaint_id: int,
    current_user: User,
) -> list[Resolution]:
    """List chronological resolutions for a complaint accessible to owner, dept officer, or admin."""
    complaint = db.scalar(select(Complaint).where(Complaint.id == complaint_id))
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    if current_user.role == UserRole.CITIZEN:
        if complaint.citizen_id != current_user.id:
            raise NotFoundException("Complaint not found.")
    elif current_user.role == UserRole.OFFICER:
        if (
            current_user.department_id is None
            or complaint.department_id != current_user.department_id
        ):
            raise ForbiddenException(
                "You can only view resolutions for complaints in your department."
            )
    elif current_user.role != UserRole.ADMIN:
        raise ForbiddenException("Permission denied.")

    stmt = (
        select(Resolution)
        .options(
            joinedload(Resolution.officer),
            joinedload(Resolution.evidence_images),
        )
        .where(Resolution.complaint_id == complaint.id)
        .order_by(Resolution.resolved_at.asc(), Resolution.id.asc())
    )
    return list(db.scalars(stmt).unique().all())
