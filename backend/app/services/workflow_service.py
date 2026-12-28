"""Controlled complaint status lifecycle and officer processing business logic."""

import logging
from typing import Optional

from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppException, ConflictException, ForbiddenException, NotFoundException
from app.models.assignment import ComplaintAssignment
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.enums import ComplaintActionType, ComplaintStatus, UserRole
from app.models.user import User
from app.services import notification_service

logger = logging.getLogger(__name__)

# Controlled complaint lifecycle transition map
ALLOWED_STATUS_TRANSITIONS: dict[ComplaintStatus, set[ComplaintStatus]] = {
    ComplaintStatus.SUBMITTED: {
        ComplaintStatus.UNDER_REVIEW,
        ComplaintStatus.ASSIGNED,
        ComplaintStatus.REJECTED_BY_OFFICER,
    },
    ComplaintStatus.UNDER_REVIEW: {
        ComplaintStatus.ASSIGNED,
        ComplaintStatus.IN_PROGRESS,
        ComplaintStatus.REJECTED_BY_OFFICER,
    },
    ComplaintStatus.ASSIGNED: {
        ComplaintStatus.UNDER_REVIEW,
        ComplaintStatus.IN_PROGRESS,
        ComplaintStatus.REJECTED_BY_OFFICER,
    },
    ComplaintStatus.IN_PROGRESS: {
        ComplaintStatus.RESOLVED,
        ComplaintStatus.REJECTED_BY_OFFICER,
    },
    ComplaintStatus.RESOLVED: {
        ComplaintStatus.CLOSED,
        ComplaintStatus.REOPENED,
    },
    ComplaintStatus.REOPENED: {
        ComplaintStatus.UNDER_REVIEW,
        ComplaintStatus.ASSIGNED,
        ComplaintStatus.IN_PROGRESS,
        ComplaintStatus.RESOLVED,
    },
    ComplaintStatus.CLOSED: set(),
    ComplaintStatus.REJECTED_BY_OFFICER: {
        ComplaintStatus.REOPENED,
    },
}


def update_complaint_status(
    db: Session,
    complaint_id: int,
    new_status: ComplaintStatus,
    actor: User,
    remarks: Optional[str] = None,
    expected_current_status: Optional[ComplaintStatus] = None,
) -> Complaint:
    """Validate authorization and lifecycle transition, then update status and log history."""
    if actor.role not in {UserRole.OFFICER, UserRole.ADMIN}:
        raise ForbiddenException("Only assigned officers or administrators can update status.")

    # Row-level lock prevents concurrent conflicting status transitions
    complaint = db.scalar(
        select(Complaint)
        .where(Complaint.id == complaint_id)
        .with_for_update()
    )
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    if actor.role == UserRole.OFFICER:
        if actor.department_id is None or complaint.department_id != actor.department_id:
            raise ForbiddenException(
                "You can only process complaints belonging to your assigned department."
            )
        if complaint.assigned_officer_id != actor.id:
            raise ForbiddenException(
                "Only the officer assigned to this complaint can update its status."
            )

    if expected_current_status is not None and complaint.status != expected_current_status:
        raise ConflictException(
            f"Complaint status changed concurrently (current='{complaint.status.value}', expected='{expected_current_status.value}')."
        )

    current_status = complaint.status
    if new_status == current_status:
        raise AppException(f"Complaint is already in '{current_status.value}' status.")

    if new_status == ComplaintStatus.RESOLVED:
        raise AppException(
            "Complaints must be resolved via the formal resolution submission endpoint "
            "so a Resolution record is created."
        )

    allowed_targets = ALLOWED_STATUS_TRANSITIONS.get(current_status, set())
    if new_status not in allowed_targets:
        raise AppException(
            f"Invalid status transition from '{current_status.value}' to '{new_status.value}'."
        )

    if new_status == ComplaintStatus.REJECTED_BY_OFFICER and (
        not remarks or len(remarks.strip()) < 5
    ):
        raise AppException(
            "Investigation remarks (at least 5 characters) are required when rejecting a complaint."
        )

    is_admin_reopen_from_rejection = (
        current_status == ComplaintStatus.REJECTED_BY_OFFICER
        and new_status == ComplaintStatus.REOPENED
    )
    if is_admin_reopen_from_rejection:
        if actor.role != UserRole.ADMIN:
            raise ForbiddenException(
                "Only an Administrator can reopen an officer-rejected complaint for governance review."
            )
        if not remarks or len(remarks.strip()) < 5:
            raise AppException(
                "Governance review remarks (at least 5 characters) are required when reopening an officer-rejected complaint."
            )

    try:
        complaint.status = new_status
        if is_admin_reopen_from_rejection:
            complaint.assigned_officer_id = None
            db.execute(
                update(ComplaintAssignment)
                .where(
                    ComplaintAssignment.complaint_id == complaint.id,
                    ComplaintAssignment.is_current.is_(True),
                )
                .values(is_current=False)
            )
        db.add(complaint)

        history_action = (
            ComplaintActionType.REOPENED
            if is_admin_reopen_from_rejection
            else ComplaintActionType.STATUS_CHANGED
        )
        history_entry = ComplaintHistory(
            complaint_id=complaint.id,
            actor_id=actor.id,
            action_type=history_action,
            old_value=current_status.value,
            new_value=new_status.value,
            remarks=remarks,
        )
        db.add(history_entry)
        db.flush()

        status_label = new_status.value.replace("_", " ").title()
        notif_title = (
            "Complaint Reopened for Review"
            if is_admin_reopen_from_rejection
            else "Complaint Status Updated"
        )
        notif_message = (
            f"Your rejected complaint {complaint.tracking_id} was reopened by an Administrator for department review."
            if is_admin_reopen_from_rejection
            else f"Your complaint {complaint.tracking_id} status has been updated to {status_label}."
        )
        notification_service.create_notification(
            db=db,
            user_id=complaint.citizen_id,
            complaint_id=complaint.id,
            title=notif_title,
            message=notif_message,
            notification_type=(
                "complaint_reopened" if is_admin_reopen_from_rejection else "status_updated"
            ),
            event_key=f"status_changed:{history_entry.id}",
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info(
        "Complaint id=%s status changed %s -> %s by user_id=%s",
        complaint.id,
        current_status.value,
        new_status.value,
        actor.id,
    )

    refreshed = db.scalar(
        select(Complaint)
        .options(
            joinedload(Complaint.category),
            joinedload(Complaint.department),
            joinedload(Complaint.assigned_officer),
            joinedload(Complaint.images),
        )
        .where(Complaint.id == complaint.id)
    )
    assert refreshed is not None
    return refreshed


def reopen_complaint(
    db: Session,
    complaint_id: int,
    citizen: User,
    reason: str,
) -> Complaint:
    """Allow the complaint-owning citizen to reopen a RESOLVED complaint with a reason."""
    if citizen.role != UserRole.CITIZEN:
        raise ForbiddenException("Only citizens can reopen their own complaints.")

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

    if complaint.status != ComplaintStatus.RESOLVED:
        raise AppException(
            f"Only resolved complaints can be reopened (current status='{complaint.status.value}')."
        )

    try:
        complaint.status = ComplaintStatus.REOPENED
        db.add(complaint)

        history_entry = ComplaintHistory(
            complaint_id=complaint.id,
            actor_id=citizen.id,
            action_type=ComplaintActionType.REOPENED,
            old_value=ComplaintStatus.RESOLVED.value,
            new_value=ComplaintStatus.REOPENED.value,
            remarks=reason,
        )
        db.add(history_entry)
        db.flush()

        if complaint.assigned_officer_id is not None:
            notification_service.create_notification(
                db=db,
                user_id=complaint.assigned_officer_id,
                complaint_id=complaint.id,
                title="Complaint Reopened",
                message=(
                    f"Complaint {complaint.tracking_id} has been reopened by the citizen."
                ),
                notification_type="complaint_reopened",
                event_key=f"reopened:{history_entry.id}:officer",
            )

        admin_ids = notification_service.get_active_admin_ids(db)
        notification_service.notify_users(
            db=db,
            user_ids=admin_ids,
            complaint_id=complaint.id,
            title="Complaint Reopened",
            message=(
                f"Complaint {complaint.tracking_id} has been reopened by the citizen."
            ),
            notification_type="complaint_reopened",
            event_key_prefix=f"reopened:{history_entry.id}:admin",
        )

        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info(
        "Complaint id=%s reopened by citizen_id=%s",
        complaint.id,
        citizen.id,
    )

    refreshed = db.scalar(
        select(Complaint)
        .options(
            joinedload(Complaint.category),
            joinedload(Complaint.department),
            joinedload(Complaint.assigned_officer),
            joinedload(Complaint.images),
        )
        .where(Complaint.id == complaint.id)
    )
    assert refreshed is not None
    return refreshed
