"""User profile and Admin staff-management services."""

import logging
from typing import Optional

from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import (
    AppException,
    ConflictException,
    NotFoundException,
    UnauthorizedException,
)
from app.core.security import hash_password, verify_password
from app.models.complaint import Complaint
from app.models.department import Department
from app.models.enums import ComplaintStatus, UserRole
from app.models.user import User
from app.schemas.auth import ChangePasswordRequest
from app.schemas.user import (
    AdminCreateUserRequest,
    AdminUserUpdateRequest,
    UserProfileUpdateRequest,
)

logger = logging.getLogger(__name__)


def update_own_profile(db: Session, user: User, payload: UserProfileUpdateRequest) -> User:
    """Update the authenticated user's own profile fields."""
    if payload.full_name is not None:
        cleaned = payload.full_name.strip()
        if len(cleaned) < 2:
            raise AppException("Full name must contain at least 2 characters.")
        user.full_name = cleaned
    if payload.phone is not None:
        user.phone = payload.phone.strip() or None
    if payload.address is not None:
        user.address = payload.address.strip() or None

    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def change_own_password(db: Session, user: User, payload: ChangePasswordRequest) -> None:
    """Verify current password and update password hash for the authenticated user."""
    if not verify_password(payload.current_password, user.password_hash):
        raise UnauthorizedException("Current password is incorrect.")

    user.password_hash = hash_password(payload.new_password)
    db.add(user)
    db.commit()
    logger.info("Password updated for user_id=%s", user.id)


def admin_create_user(db: Session, payload: AdminCreateUserRequest) -> User:
    """Allow an Admin to create an officer, admin, or citizen account."""
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise ConflictException("An account with this email already exists.")

    if payload.department_id is not None:
        department = db.scalar(
            select(Department).where(Department.id == payload.department_id)
        )
        if department is None or not department.is_active:
            raise NotFoundException("Selected department does not exist or is inactive.")

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone.strip() if payload.phone else None,
        address=payload.address.strip() if payload.address else None,
        password_hash=hash_password(payload.password),
        role=payload.role,
        department_id=payload.department_id,
        is_active=True,
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise ConflictException("An account with this email already exists.") from exc

    logger.info("Admin created user_id=%s with role=%s", user.id, user.role.value)
    return user


def admin_list_users(
    db: Session,
    role: Optional[UserRole] = None,
    department_id: Optional[int] = None,
    is_active: Optional[bool] = None,
    search: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
) -> tuple[list[User], int]:
    """List users for Admin management with search, filters, and total count."""
    base_stmt = select(User)
    if role is not None:
        base_stmt = base_stmt.where(User.role == role)
    if department_id is not None:
        base_stmt = base_stmt.where(User.department_id == department_id)
    if is_active is not None:
        base_stmt = base_stmt.where(User.is_active.is_(is_active))
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        base_stmt = base_stmt.where(
            or_(User.full_name.ilike(pattern), User.email.ilike(pattern))
        )

    total = int(db.scalar(select(func.count()).select_from(base_stmt.subquery())) or 0)
    items = list(
        db.scalars(base_stmt.order_by(User.id).offset(skip).limit(limit)).all()
    )
    return items, total


def admin_get_user_by_id(db: Session, user_id: int) -> User:
    """Fetch a user by ID or raise NotFoundException."""
    user = db.scalar(select(User).where(User.id == user_id))
    if user is None:
        raise NotFoundException("User not found.")
    return user


def admin_update_user(
    db: Session,
    target_user_id: int,
    payload: AdminUserUpdateRequest,
    acting_admin: User,
) -> User:
    """Safely update editable user profile/status fields without allowing role escalation."""
    target_user = admin_get_user_by_id(db, target_user_id)

    if payload.is_active is False and target_user.id == acting_admin.id:
        raise AppException("Administrators cannot deactivate their own account.")

    if "department_id" in payload.model_fields_set:
        if payload.department_id is not None:
            if target_user.role != UserRole.OFFICER:
                raise AppException("Only Officer accounts can be assigned to a department.")
            department = db.scalar(
                select(Department).where(Department.id == payload.department_id)
            )
            if department is None:
                raise NotFoundException(
                    f"Department with id={payload.department_id} does not exist."
                )
            if not department.is_active:
                raise AppException("Cannot assign an officer to an inactive department.")
            old_dept_id = target_user.department_id
            if old_dept_id != payload.department_id:
                target_user.department_id = payload.department_id
                db.execute(
                    update(Complaint)
                    .where(
                        Complaint.assigned_officer_id == target_user.id,
                        Complaint.department_id == old_dept_id,
                        Complaint.status.notin_(
                            [
                                ComplaintStatus.RESOLVED,
                                ComplaintStatus.CLOSED,
                                ComplaintStatus.REJECTED_BY_OFFICER,
                            ]
                        ),
                    )
                    .values(assigned_officer_id=None)
                )
        elif target_user.role == UserRole.OFFICER:
            raise AppException("Officer accounts must remain assigned to a department.")

    if payload.full_name is not None:
        target_user.full_name = payload.full_name
    if "phone" in payload.model_fields_set:
        target_user.phone = payload.phone.strip() if payload.phone else None
    if "address" in payload.model_fields_set:
        target_user.address = payload.address.strip() if payload.address else None
    if payload.is_active is not None:
        target_user.is_active = payload.is_active

    db.add(target_user)
    db.commit()
    db.refresh(target_user)
    logger.info("Admin user_id=%s updated user_id=%s", acting_admin.id, target_user.id)
    return target_user


def admin_update_user_status(
    db: Session,
    target_user_id: int,
    is_active: bool,
    acting_admin: User,
) -> User:
    """Activate or deactivate a user account (preventing self-deactivation)."""
    target_user = admin_get_user_by_id(db, target_user_id)
    if target_user.id == acting_admin.id and not is_active:
        raise AppException("Administrators cannot deactivate their own account.")

    target_user.is_active = is_active
    db.add(target_user)
    db.commit()
    db.refresh(target_user)
    logger.info(
        "Admin user_id=%s updated user_id=%s is_active=%s",
        acting_admin.id,
        target_user.id,
        is_active,
    )
    return target_user
