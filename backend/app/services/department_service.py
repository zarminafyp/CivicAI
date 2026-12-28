"""Business logic for managing government departments."""

import logging
from typing import Optional

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import AppException, ConflictException, NotFoundException
from app.models.department import Department
from app.schemas.department import DepartmentCreateRequest, DepartmentUpdateRequest

logger = logging.getLogger(__name__)


def _check_department_uniqueness(
    db: Session,
    name: Optional[str] = None,
    code: Optional[str] = None,
    exclude_id: Optional[int] = None,
) -> None:
    """Verify department code and name are unique (case-insensitive)."""
    if code is not None:
        stmt = select(Department).where(func.lower(Department.code) == code.lower())
        if exclude_id is not None:
            stmt = stmt.where(Department.id != exclude_id)
        if db.scalar(stmt) is not None:
            raise ConflictException(f"Department code '{code}' already exists.")

    if name is not None:
        stmt = select(Department).where(func.lower(Department.name) == name.lower())
        if exclude_id is not None:
            stmt = stmt.where(Department.id != exclude_id)
        if db.scalar(stmt) is not None:
            raise ConflictException(f"Department name '{name}' already exists.")


def create_department(db: Session, payload: DepartmentCreateRequest) -> Department:
    """Create a new active government department."""
    _check_department_uniqueness(db, name=payload.name, code=payload.code)

    department = Department(
        name=payload.name,
        code=payload.code,
        description=payload.description,
        is_active=True,
    )

    try:
        db.add(department)
        db.commit()
        db.refresh(department)
    except IntegrityError as exc:
        db.rollback()
        logger.warning("Department creation conflict for code=%s", payload.code)
        raise ConflictException("Department name or code already exists.") from exc

    logger.info("Department created (id=%s, code=%s)", department.id, department.code)
    return department


def get_department_by_id(db: Session, department_id: int) -> Department:
    """Retrieve a department by ID or raise NotFoundException."""
    department = db.scalar(select(Department).where(Department.id == department_id))
    if department is None:
        raise NotFoundException("Department not found.")
    return department


def list_departments(
    db: Session,
    search: Optional[str] = None,
    is_active: Optional[bool] = None,
    skip: int = 0,
    limit: int = 50,
) -> tuple[list[Department], int]:
    """List departments with optional search, status filtering, and pagination."""
    base_stmt = select(Department)

    if is_active is not None:
        base_stmt = base_stmt.where(Department.is_active == is_active)

    if search:
        pattern = f"%{search.strip()}%"
        base_stmt = base_stmt.where(
            or_(
                Department.name.ilike(pattern),
                Department.code.ilike(pattern),
            )
        )

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = base_stmt.order_by(Department.id).offset(skip).limit(limit)
    items = list(db.scalars(items_stmt).all())
    return items, total


def update_department(
    db: Session,
    department_id: int,
    payload: DepartmentUpdateRequest,
) -> Department:
    """Update editable fields of an existing department."""
    department = get_department_by_id(db, department_id)

    _check_department_uniqueness(
        db,
        name=payload.name,
        code=payload.code,
        exclude_id=department.id,
    )

    if payload.name is not None:
        department.name = payload.name
    if payload.code is not None:
        department.code = payload.code
    if "description" in payload.model_fields_set:
        department.description = payload.description

    try:
        db.add(department)
        db.commit()
        db.refresh(department)
    except IntegrityError as exc:
        db.rollback()
        raise ConflictException("Department name or code already exists.") from exc

    logger.info("Department updated (id=%s, code=%s)", department.id, department.code)
    return department


def update_department_status(
    db: Session,
    department_id: int,
    is_active: bool,
) -> Department:
    """Activate or deactivate a department while preventing redundant status transitions."""
    department = get_department_by_id(db, department_id)

    if department.is_active == is_active:
        state_label = "active" if is_active else "inactive"
        raise AppException(f"Department is already {state_label}.")

    department.is_active = is_active
    db.add(department)
    db.commit()
    db.refresh(department)

    logger.info("Department id=%s status updated to is_active=%s", department.id, is_active)
    return department
