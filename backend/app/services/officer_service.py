"""Admin officer management business logic."""

import logging
from typing import Optional

from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppException, ConflictException, NotFoundException
from app.core.security import hash_password
from app.models.complaint import Complaint
from app.models.department import Department
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.officer import OfficerCreateRequest, OfficerUpdateRequest
from app.services.sla_service import TERMINAL_COMPLAINT_STATUSES

logger = logging.getLogger(__name__)


def _attach_active_complaint_counts(db: Session, officers: list[User]) -> None:
    """Populate transient active_complaints_count on Officer instances from non-terminal complaints."""
    if not officers:
        return
    officer_ids = [officer.id for officer in officers]
    rows = db.execute(
        select(Complaint.assigned_officer_id, func.count(Complaint.id))
        .where(
            Complaint.assigned_officer_id.in_(officer_ids),
            Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
        )
        .group_by(Complaint.assigned_officer_id)
    ).all()
    counts_by_officer = {int(oid): int(cnt) for oid, cnt in rows if oid is not None}
    for officer in officers:
        setattr(officer, "active_complaints_count", counts_by_officer.get(officer.id, 0))


def _validate_active_department(db: Session, department_id: int) -> Department:
    """Verify target department exists and is active."""
    department = db.scalar(select(Department).where(Department.id == department_id))
    if department is None:
        raise NotFoundException(f"Department with id={department_id} does not exist.")
    if not department.is_active:
        raise AppException("Cannot assign an officer to an inactive department.")
    return department


def create_officer(db: Session, payload: OfficerCreateRequest) -> User:
    """Create a new Officer account bound to an active department."""
    normalized_email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == normalized_email)) is not None:
        raise ConflictException("An account with this email already exists.")

    _validate_active_department(db, payload.department_id)

    officer = User(
        full_name=payload.full_name,
        email=normalized_email,
        phone=payload.phone.strip() if payload.phone else None,
        address=payload.address.strip() if payload.address else None,
        password_hash=hash_password(payload.password),
        role=UserRole.OFFICER,
        department_id=payload.department_id,
        is_active=True,
    )

    try:
        db.add(officer)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictException("An account with this email already exists.") from exc

    logger.info(
        "Officer created (id=%s, department_id=%s)",
        officer.id,
        officer.department_id,
    )
    return get_officer_by_id(db, officer.id)


def list_officers(
    db: Session,
    department_id: Optional[int] = None,
    is_active: Optional[bool] = None,
    search: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
) -> tuple[list[User], int]:
    """List officers with optional department, status, search filters, and pagination."""
    base_stmt = select(User).where(User.role == UserRole.OFFICER)

    if department_id is not None:
        base_stmt = base_stmt.where(User.department_id == department_id)
    if is_active is not None:
        base_stmt = base_stmt.where(User.is_active == is_active)
    if search:
        pattern = f"%{search.strip()}%"
        base_stmt = base_stmt.where(
            or_(
                User.full_name.ilike(pattern),
                User.email.ilike(pattern),
            )
        )

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        base_stmt.options(joinedload(User.department))
        .order_by(User.id)
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).all())
    _attach_active_complaint_counts(db, items)
    return items, total


def get_officer_by_id(db: Session, officer_id: int) -> User:
    """Fetch an Officer account by ID with department info, or raise 404."""
    stmt = (
        select(User)
        .options(joinedload(User.department))
        .where(User.id == officer_id, User.role == UserRole.OFFICER)
    )
    officer = db.scalar(stmt)
    if officer is None:
        raise NotFoundException("Officer not found.")
    _attach_active_complaint_counts(db, [officer])
    return officer


def update_officer(db: Session, officer_id: int, payload: OfficerUpdateRequest) -> User:
    """Update an Officer's profile details or department association."""
    officer = get_officer_by_id(db, officer_id)

    old_department_id = officer.department_id
    if payload.department_id is not None and payload.department_id != old_department_id:
        _validate_active_department(db, payload.department_id)
        officer.department_id = payload.department_id
        # Unassign officer from active open complaints in their previous department
        db.execute(
            update(Complaint)
            .where(
                Complaint.assigned_officer_id == officer.id,
                Complaint.department_id == old_department_id,
                Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
            )
            .values(assigned_officer_id=None)
        )

    if payload.full_name is not None:
        officer.full_name = payload.full_name
    if "phone" in payload.model_fields_set:
        officer.phone = payload.phone.strip() if payload.phone else None
    if "address" in payload.model_fields_set:
        officer.address = payload.address.strip() if payload.address else None

    try:
        db.add(officer)
        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info("Officer updated (id=%s, department_id=%s)", officer.id, officer.department_id)
    return get_officer_by_id(db, officer.id)


def update_officer_status(db: Session, officer_id: int, is_active: bool) -> User:
    """Activate or deactivate an Officer account while preventing redundant transitions."""
    officer = get_officer_by_id(db, officer_id)

    if officer.is_active == is_active:
        state_label = "active" if is_active else "inactive"
        raise AppException(f"Officer is already {state_label}.")

    officer.is_active = is_active
    db.add(officer)
    db.commit()

    logger.info("Officer id=%s status updated to is_active=%s", officer.id, is_active)
    return get_officer_by_id(db, officer.id)
