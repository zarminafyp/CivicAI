"""Priority management, SLA deadline calculation, overdue detection, and escalation services."""

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppException, NotFoundException
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.enums import ComplaintActionType, ComplaintStatus, PriorityLevel
from app.models.user import User
from app.services import notification_service

logger = logging.getLogger(__name__)

# Terminal lifecycle states that are never marked overdue or escalated
TERMINAL_COMPLAINT_STATUSES: set[ComplaintStatus] = {
    ComplaintStatus.RESOLVED,
    ComplaintStatus.CLOSED,
    ComplaintStatus.REJECTED_BY_OFFICER,
}

DEFAULT_COMPLAINT_PRIORITY: PriorityLevel = PriorityLevel.MEDIUM


def _ensure_utc(dt: datetime) -> datetime:
    """Normalize a datetime to timezone-aware UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def calculate_sla_due_at(created_at: datetime, default_sla_hours: Optional[int]) -> datetime:
    """Calculate the UTC SLA deadline snapshot from a category's default_sla_hours."""
    if default_sla_hours is None or default_sla_hours <= 0:
        raise AppException("Selected category does not have a valid SLA configuration.")
    return _ensure_utc(created_at) + timedelta(hours=default_sla_hours)


def is_complaint_overdue(
    due_at: Optional[datetime],
    status: ComplaintStatus,
    now: Optional[datetime] = None,
) -> bool:
    """Determine whether a complaint is overdue without altering its lifecycle status."""
    if due_at is None or status in TERMINAL_COMPLAINT_STATUSES:
        return False
    current_utc = _ensure_utc(now) if now is not None else datetime.now(timezone.utc)
    return _ensure_utc(due_at) <= current_utc


def override_complaint_priority(
    db: Session,
    complaint_id: int,
    priority: PriorityLevel,
    reason: str,
    admin_user: User,
) -> Complaint:
    """Admin-only priority override preserving ai_suggested_priority and logging history."""
    complaint = db.scalar(
        select(Complaint)
        .where(Complaint.id == complaint_id)
        .with_for_update()
    )
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    if complaint.final_priority == priority:
        # Avoid redundant history entries when the requested priority matches current priority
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

    previous_priority = complaint.final_priority.value if complaint.final_priority else None

    try:
        complaint.final_priority = priority
        complaint.is_priority_overridden = True
        complaint.priority_override_reason = reason
        db.add(complaint)

        history_entry = ComplaintHistory(
            complaint_id=complaint.id,
            actor_id=admin_user.id,
            action_type=ComplaintActionType.PRIORITY_OVERRIDDEN,
            old_value=previous_priority,
            new_value=priority.value,
            remarks=reason,
        )
        db.add(history_entry)
        db.flush()

        # Never include internal override reason in notifications
        priority_label = priority.value.capitalize()
        notification_service.create_notification(
            db=db,
            user_id=complaint.citizen_id,
            complaint_id=complaint.id,
            title="Complaint Priority Updated",
            message=(
                f"Priority for your complaint {complaint.tracking_id} has been set to {priority_label}."
            ),
            notification_type="priority_updated",
            event_key=f"priority_overridden:{history_entry.id}:citizen",
        )
        if complaint.assigned_officer_id is not None:
            notification_service.create_notification(
                db=db,
                user_id=complaint.assigned_officer_id,
                complaint_id=complaint.id,
                title="Complaint Priority Updated",
                message=(
                    f"Priority for assigned complaint {complaint.tracking_id} has been updated to {priority_label}."
                ),
                notification_type="priority_updated",
                event_key=f"priority_overridden:{history_entry.id}:officer",
            )
        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info(
        "Complaint id=%s priority overridden %s -> %s by admin user_id=%s",
        complaint.id,
        previous_priority,
        priority.value,
        admin_user.id,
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


def get_overdue_complaints(
    db: Session,
    skip: int = 0,
    limit: int = 20,
    now: Optional[datetime] = None,
) -> tuple[list[Complaint], int]:
    """Retrieve paginated non-terminal overdue complaints ordered oldest-deadline first."""
    current_utc = _ensure_utc(now) if now is not None else datetime.now(timezone.utc)

    base_stmt = select(Complaint).where(
        Complaint.due_at.is_not(None),
        Complaint.due_at <= current_utc,
        Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
    )

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        base_stmt.options(
            joinedload(Complaint.category),
            joinedload(Complaint.department),
            joinedload(Complaint.assigned_officer),
            joinedload(Complaint.images),
        )
        .order_by(Complaint.due_at.asc(), Complaint.id.asc())
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).unique().all())
    return items, total


def escalate_overdue_complaints(
    db: Session,
    actor_id: Optional[int] = None,
    now: Optional[datetime] = None,
) -> dict[str, int]:
    """Idempotently escalate all eligible overdue non-terminal complaints using row locks."""
    current_utc = _ensure_utc(now) if now is not None else datetime.now(timezone.utc)

    already_escalated_count = int(
        db.scalar(
            select(func.count())
            .select_from(Complaint)
            .where(
                Complaint.due_at.is_not(None),
                Complaint.due_at <= current_utc,
                Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
                Complaint.is_escalated.is_(True),
            )
        )
        or 0
    )

    candidate_ids = list(
        db.scalars(
            select(Complaint.id)
            .where(
                Complaint.due_at.is_not(None),
                Complaint.due_at <= current_utc,
                Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
                Complaint.is_escalated.is_(False),
            )
            .order_by(Complaint.due_at.asc(), Complaint.id.asc())
        ).all()
    )

    eligible_count = len(candidate_ids)
    escalated_count = 0
    skipped_count = 0

    admin_ids = notification_service.get_active_admin_ids(db)

    try:
        for cid in candidate_ids:
            complaint = db.scalar(
                select(Complaint)
                .where(Complaint.id == cid)
                .with_for_update()
            )
            if (
                complaint is None
                or complaint.is_escalated
                or complaint.due_at is None
                or _ensure_utc(complaint.due_at) > current_utc
                or complaint.status in TERMINAL_COMPLAINT_STATUSES
            ):
                skipped_count += 1
                continue

            complaint.is_escalated = True
            complaint.escalated_at = current_utc
            db.add(complaint)

            due_iso = _ensure_utc(complaint.due_at).isoformat()
            esc_iso = current_utc.isoformat()
            db.add(
                ComplaintHistory(
                    complaint_id=complaint.id,
                    actor_id=actor_id,
                    action_type=ComplaintActionType.ESCALATED,
                    old_value="false",
                    new_value="true",
                    remarks=(
                        f"Escalated due to SLA breach (due_at={due_iso}, escalated_at={esc_iso})."
                    ),
                )
            )

            notification_service.notify_users(
                db=db,
                user_ids=admin_ids,
                complaint_id=complaint.id,
                title="Complaint SLA Escalated",
                message=(
                    f"Complaint {complaint.tracking_id} has breached its SLA deadline "
                    "and requires attention."
                ),
                notification_type="complaint_escalated",
                event_key_prefix=f"escalated:{complaint.id}",
            )
            if complaint.assigned_officer_id is not None:
                notification_service.create_notification(
                    db=db,
                    user_id=complaint.assigned_officer_id,
                    complaint_id=complaint.id,
                    title="Assigned Complaint Escalated",
                    message=(
                        f"Assigned complaint {complaint.tracking_id} has breached its SLA "
                        "deadline and requires urgent attention."
                    ),
                    notification_type="complaint_escalated",
                    event_key=f"escalated:{complaint.id}:u{complaint.assigned_officer_id}",
                )

            escalated_count += 1

        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info(
        "Escalation run completed: eligible=%d escalated=%d skipped=%d already_escalated=%d",
        eligible_count,
        escalated_count,
        skipped_count,
        already_escalated_count,
    )
    return {
        "eligible_count": eligible_count,
        "escalated_count": escalated_count,
        "skipped_count": skipped_count,
        "already_escalated_count": already_escalated_count,
    }
