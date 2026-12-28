"""Reusable department routing and assignment history business logic."""

import logging
from typing import Optional

from sqlalchemy import func, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppException, NotFoundException
from app.models.ai_analysis import AIAnalysis
from app.models.assignment import ComplaintAssignment
from app.models.category import Category
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.department import Department
from app.models.enums import (
    AITaskType,
    ComplaintActionType,
    ComplaintStatus,
    UserRole,
)
from app.models.user import User
from app.services import notification_service
from app.services.sla_service import TERMINAL_COMPLAINT_STATUSES

logger = logging.getLogger(__name__)

MAX_ACTIVE_COMPLAINTS_PER_OFFICER = 20


def resolve_default_department_for_category(
    db: Session, category_id: int
) -> tuple[Category, Department]:
    """Validate an active category and its active default department for complaint routing."""
    category = db.scalar(
        select(Category)
        .options(joinedload(Category.default_department))
        .where(Category.id == category_id)
    )
    if category is None:
        raise NotFoundException(f"Category with id={category_id} does not exist.")
    if not category.is_active:
        raise AppException("Selected complaint category is currently inactive.")

    department = category.default_department
    if department is None:
        raise NotFoundException(
            f"No default department configured for category '{category.name}'."
        )
    if not department.is_active:
        raise AppException(
            f"Default department '{department.name}' for this category is currently inactive."
        )

    return category, department


def record_initial_department_routing(
    db: Session,
    complaint: Complaint,
    category: Category,
    department: Department,
) -> ComplaintAssignment:
    """Add initial ComplaintAssignment and MAPPED_DEPARTMENT history inside active transaction."""
    assignment = ComplaintAssignment(
        complaint_id=complaint.id,
        department_id=department.id,
        officer_id=None,
        assigned_by_id=None,
        assignment_reason=f"Auto-routed from category '{category.name}' ({department.code}).",
        is_current=True,
    )
    db.add(assignment)

    routing_history = ComplaintHistory(
        complaint_id=complaint.id,
        actor_id=None,
        action_type=ComplaintActionType.MAPPED_DEPARTMENT,
        old_value=None,
        new_value=department.code,
        remarks=f"Automatically routed to {department.name} ({department.code}).",
    )
    db.add(routing_history)
    return assignment


def reassign_complaint_department(
    db: Session,
    complaint_id: int,
    new_department_id: int,
    admin_user: User,
    reason: Optional[str] = None,
) -> Complaint:
    """Reassign a complaint to another active department while preserving assignment history."""
    complaint = db.scalar(
        select(Complaint)
        .where(Complaint.id == complaint_id)
        .with_for_update()
    )
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    if complaint.status in TERMINAL_COMPLAINT_STATUSES:
        raise AppException(
            f"Cannot reassign department for a complaint in '{complaint.status.value}' status."
        )

    new_department = db.scalar(
        select(Department).where(Department.id == new_department_id)
    )
    if new_department is None:
        raise NotFoundException(f"Department with id={new_department_id} does not exist.")
    if not new_department.is_active:
        raise AppException("Cannot reassign complaint to an inactive department.")

    if complaint.department_id == new_department.id:
        raise AppException("Complaint is already assigned to this department.")

    old_department = (
        db.scalar(select(Department).where(Department.id == complaint.department_id))
        if complaint.department_id is not None
        else None
    )
    old_department_code = old_department.code if old_department else None

    try:
        # Mark any current assignment rows as historical
        db.execute(
            update(ComplaintAssignment)
            .where(
                ComplaintAssignment.complaint_id == complaint.id,
                ComplaintAssignment.is_current.is_(True),
            )
            .values(is_current=False)
        )

        complaint.department_id = new_department.id
        # Clear any officer from the previous department upon department change
        previous_status = complaint.status
        complaint.assigned_officer_id = None
        statuses_requiring_reset = {
            ComplaintStatus.ASSIGNED,
            ComplaintStatus.IN_PROGRESS,
            ComplaintStatus.REOPENED,
        }
        status_reset = previous_status in statuses_requiring_reset
        if status_reset:
            complaint.status = ComplaintStatus.SUBMITTED
        db.add(complaint)

        assignment_reason = (
            reason
            or f"Reassigned by admin from {old_department_code or 'unassigned'} to {new_department.code}."
        )
        new_assignment = ComplaintAssignment(
            complaint_id=complaint.id,
            department_id=new_department.id,
            officer_id=None,
            assigned_by_id=admin_user.id,
            assignment_reason=assignment_reason,
            is_current=True,
        )
        db.add(new_assignment)

        history_entry = ComplaintHistory(
            complaint_id=complaint.id,
            actor_id=admin_user.id,
            action_type=ComplaintActionType.REASSIGNED,
            old_value=old_department_code,
            new_value=new_department.code,
            remarks=assignment_reason,
        )
        db.add(history_entry)

        if status_reset:
            db.add(
                ComplaintHistory(
                    complaint_id=complaint.id,
                    actor_id=admin_user.id,
                    action_type=ComplaintActionType.STATUS_CHANGED,
                    old_value=previous_status.value,
                    new_value=ComplaintStatus.SUBMITTED.value,
                    remarks="Officer assignment cleared and status normalized due to department reassignment.",
                )
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info(
        "Complaint id=%s reassigned from %s to %s by admin user_id=%s",
        complaint.id,
        old_department_code,
        new_department.code,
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


def assign_complaint_to_officer(
    db: Session,
    complaint_id: int,
    officer_id: int,
    admin_user: User,
    reason: Optional[str] = None,
) -> Complaint:
    """Assign or reassign a complaint to an active officer in the complaint's current department."""
    complaint = db.scalar(
        select(Complaint)
        .where(Complaint.id == complaint_id)
        .with_for_update()
    )
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    if complaint.department_id is None:
        raise AppException("Complaint must be routed to a department before officer assignment.")

    if complaint.status in {ComplaintStatus.CLOSED, ComplaintStatus.REJECTED_BY_OFFICER}:
        raise AppException(
            f"Cannot assign an officer to a complaint in '{complaint.status.value}' status."
        )

    officer = db.scalar(select(User).where(User.id == officer_id))
    if officer is None:
        raise NotFoundException(f"Officer with id={officer_id} does not exist.")
    if officer.role != UserRole.OFFICER:
        raise AppException("Target user must have the OFFICER role.")
    if not officer.is_active:
        raise AppException("Cannot assign complaint to an inactive officer.")
    if officer.department_id != complaint.department_id:
        raise AppException(
            "Selected officer does not belong to the complaint's assigned department."
        )
    if complaint.assigned_officer_id == officer.id:
        raise AppException("Complaint is already assigned to this officer.")

    active_workload = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                Complaint.assigned_officer_id == officer.id,
                Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
            )
        )
        or 0
    )
    if active_workload >= MAX_ACTIVE_COMPLAINTS_PER_OFFICER:
        raise AppException(
            f"Officer {officer.full_name} has reached the maximum capacity of "
            f"{MAX_ACTIVE_COMPLAINTS_PER_OFFICER} active complaints."
        )

    previous_officer = (
        db.scalar(select(User).where(User.id == complaint.assigned_officer_id))
        if complaint.assigned_officer_id is not None
        else None
    )
    previous_status = complaint.status

    try:
        db.execute(
            update(ComplaintAssignment)
            .where(
                ComplaintAssignment.complaint_id == complaint.id,
                ComplaintAssignment.is_current.is_(True),
            )
            .values(is_current=False)
        )

        complaint.assigned_officer_id = officer.id
        status_transitioned = False
        if previous_status in {
            ComplaintStatus.SUBMITTED,
            ComplaintStatus.UNDER_REVIEW,
            ComplaintStatus.REOPENED,
        }:
            complaint.status = ComplaintStatus.ASSIGNED
            status_transitioned = True

        db.add(complaint)

        assignment_reason = reason or (
            f"Assigned to officer {officer.full_name}."
            if previous_officer is None
            else f"Reassigned from {previous_officer.full_name} to {officer.full_name}."
        )
        new_assignment = ComplaintAssignment(
            complaint_id=complaint.id,
            department_id=complaint.department_id,
            officer_id=officer.id,
            assigned_by_id=admin_user.id,
            assignment_reason=assignment_reason,
            is_current=True,
        )
        db.add(new_assignment)
        db.flush()

        db.add(
            ComplaintHistory(
                complaint_id=complaint.id,
                actor_id=admin_user.id,
                action_type=(
                    ComplaintActionType.ASSIGNED
                    if previous_officer is None
                    else ComplaintActionType.REASSIGNED
                ),
                old_value=previous_officer.email if previous_officer else None,
                new_value=officer.email,
                remarks=assignment_reason,
            )
        )

        if status_transitioned:
            db.add(
                ComplaintHistory(
                    complaint_id=complaint.id,
                    actor_id=admin_user.id,
                    action_type=ComplaintActionType.STATUS_CHANGED,
                    old_value=previous_status.value,
                    new_value=ComplaintStatus.ASSIGNED.value,
                    remarks="Status updated automatically upon officer assignment.",
                )
            )

        department_obj = db.scalar(
            select(Department).where(Department.id == complaint.department_id)
        )
        dept_label = department_obj.name if department_obj else f"Department #{complaint.department_id}"

        notification_service.create_notification(
            db=db,
            user_id=officer.id,
            complaint_id=complaint.id,
            title="Complaint Assigned" if previous_officer is None else "Complaint Reassigned to You",
            message=(
                f"Complaint {complaint.tracking_id} ({dept_label}) has been assigned to you."
            ),
            notification_type="complaint_assigned",
            event_key=f"assignment:{new_assignment.id}:new_officer",
        )

        if previous_officer is not None and previous_officer.id != officer.id:
            notification_service.create_notification(
                db=db,
                user_id=previous_officer.id,
                complaint_id=complaint.id,
                title="Complaint Reassigned",
                message=(
                    f"Complaint {complaint.tracking_id} has been reassigned to another officer."
                ),
                notification_type="complaint_reassigned",
                event_key=f"assignment:{new_assignment.id}:prev_officer",
            )
            notification_service.create_notification(
                db=db,
                user_id=complaint.citizen_id,
                complaint_id=complaint.id,
                title="Complaint Officer Updated",
                message=(
                    f"Your complaint {complaint.tracking_id} has been reassigned to a new officer."
                ),
                notification_type="complaint_reassigned",
                event_key=f"assignment:{new_assignment.id}:citizen",
            )
        elif status_transitioned:
            notification_service.create_notification(
                db=db,
                user_id=complaint.citizen_id,
                complaint_id=complaint.id,
                title="Complaint Status Updated",
                message=(
                    f"Your complaint {complaint.tracking_id} is now Assigned."
                ),
                notification_type="status_updated",
                event_key=f"assignment:{new_assignment.id}:citizen_assigned",
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info(
        "Complaint id=%s assigned to officer_id=%s by admin user_id=%s",
        complaint.id,
        officer.id,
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


def list_complaint_assignments(db: Session, complaint_id: int) -> list[ComplaintAssignment]:
    """Return full department and officer assignment history for a complaint (newest first)."""
    exists = db.scalar(select(Complaint.id).where(Complaint.id == complaint_id))
    if exists is None:
        raise NotFoundException("Complaint not found.")

    stmt = (
        select(ComplaintAssignment)
        .options(
            joinedload(ComplaintAssignment.department),
            joinedload(ComplaintAssignment.officer),
        )
        .where(ComplaintAssignment.complaint_id == complaint_id)
        .order_by(ComplaintAssignment.id.desc())
    )
    return list(db.scalars(stmt).all())


def review_complaint_department(
    db: Session,
    complaint_id: int,
    department_id: int,
    admin_user: User,
    reason: str,
) -> Complaint:
    """Record an audited Admin AI department review confirmation or correction."""
    complaint = db.scalar(
        select(Complaint)
        .where(Complaint.id == complaint_id)
        .with_for_update()
    )
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    if complaint.status in TERMINAL_COMPLAINT_STATUSES:
        raise AppException(
            f"Cannot perform department review on a complaint in '{complaint.status.value}' status. "
            "Reopen the complaint first if it was rejected by an officer."
        )

    target_department = db.scalar(select(Department).where(Department.id == department_id))
    if target_department is None:
        raise NotFoundException(f"Department with id={department_id} does not exist.")
    if not target_department.is_active:
        raise AppException("Cannot route complaint to an inactive department.")

    latest_text_ai = db.scalar(
        select(AIAnalysis)
        .where(
            AIAnalysis.complaint_id == complaint.id,
            AIAnalysis.task_type == AITaskType.TEXT_CLASSIFICATION,
        )
        .order_by(AIAnalysis.created_at.desc(), AIAnalysis.id.desc())
    )
    ai_label = (
        latest_text_ai.predicted_label
        if latest_text_ai and latest_text_ai.predicted_label
        else "N/A"
    )
    ai_conf = (
        f"{round(float(latest_text_ai.confidence_score) * 100)}%"
        if latest_text_ai and latest_text_ai.confidence_score is not None
        else "N/A"
    )

    if complaint.department_id != target_department.id:
        audit_reason = (
            f"AI Dept Review (AI: {ai_label} @ {ai_conf}; Selected: {target_department.code}) — {reason}"
        )
        return reassign_complaint_department(
            db=db,
            complaint_id=complaint.id,
            new_department_id=target_department.id,
            admin_user=admin_user,
            reason=audit_reason,
        )

    audit_remarks = (
        f"Admin confirmed department {target_department.name} ({target_department.code}) "
        f"[AI Prediction: {ai_label} @ {ai_conf}] — {reason}"
    )
    try:
        db.add(
            ComplaintHistory(
                complaint_id=complaint.id,
                actor_id=admin_user.id,
                action_type=ComplaintActionType.MAPPED_DEPARTMENT,
                old_value=target_department.code,
                new_value=target_department.code,
                remarks=audit_remarks,
            )
        )
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    refreshed = db.scalar(
        select(Complaint)
        .options(
            joinedload(Complaint.category),
            joinedload(Complaint.department),
            joinedload(Complaint.assigned_officer),
            joinedload(Complaint.images),
            joinedload(Complaint.ai_analyses),
        )
        .where(Complaint.id == complaint.id)
    )
    assert refreshed is not None
    return refreshed
