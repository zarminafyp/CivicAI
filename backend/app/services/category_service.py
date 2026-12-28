"""Business logic for managing configurable complaint categories."""

import logging
import re
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppException, ConflictException, NotFoundException
from app.models.category import Category
from app.models.department import Department
from app.schemas.category import CategoryCreateRequest, CategoryUpdateRequest

logger = logging.getLogger(__name__)


def slugify_category_name(name: str) -> str:
    """Generate a URL-friendly lowercase slug from a category name."""
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    if len(slug) < 2:
        raise AppException("Category name must contain alphanumeric characters to build a slug.")
    return slug


def _validate_department_for_category(db: Session, department_id: int) -> Department:
    """Ensure the referenced department exists and is active."""
    department = db.scalar(select(Department).where(Department.id == department_id))
    if department is None:
        raise NotFoundException(f"Department with id={department_id} does not exist.")
    if not department.is_active:
        raise AppException("Cannot link a category to an inactive department.")
    return department


def _check_category_uniqueness(
    db: Session,
    name: Optional[str] = None,
    slug: Optional[str] = None,
    exclude_id: Optional[int] = None,
) -> None:
    """Verify category name and slug are unique (case-insensitive)."""
    if name is not None:
        stmt = select(Category).where(func.lower(Category.name) == name.lower())
        if exclude_id is not None:
            stmt = stmt.where(Category.id != exclude_id)
        if db.scalar(stmt) is not None:
            raise ConflictException(f"Category '{name}' already exists.")

    if slug is not None:
        stmt = select(Category).where(func.lower(Category.slug) == slug.lower())
        if exclude_id is not None:
            stmt = stmt.where(Category.id != exclude_id)
        if db.scalar(stmt) is not None:
            raise ConflictException(f"Category slug '{slug}' already exists.")


def create_category(db: Session, payload: CategoryCreateRequest) -> Category:
    """Create a new configurable complaint category linked to an active department."""
    _validate_department_for_category(db, payload.default_department_id)
    slug = payload.slug or slugify_category_name(payload.name)
    _check_category_uniqueness(db, name=payload.name, slug=slug)

    category = Category(
        name=payload.name,
        slug=slug,
        description=payload.description,
        default_department_id=payload.default_department_id,
        default_sla_hours=payload.default_sla_hours,
        is_active=True,
    )

    try:
        db.add(category)
        db.commit()
        db.refresh(category)
    except IntegrityError as exc:
        db.rollback()
        logger.warning("Category creation conflict for name=%s", payload.name)
        raise ConflictException("Category name or slug already exists.") from exc

    logger.info(
        "Category created (id=%s, name=%s, default_department_id=%s)",
        category.id,
        category.name,
        category.default_department_id,
    )
    return get_category_by_id(db, category.id)


def get_category_by_id(db: Session, category_id: int) -> Category:
    """Retrieve a category with its default department or raise NotFoundException."""
    stmt = (
        select(Category)
        .options(joinedload(Category.default_department))
        .where(Category.id == category_id)
    )
    category = db.scalar(stmt)
    if category is None:
        raise NotFoundException("Category not found.")
    return category


def list_categories(
    db: Session,
    search: Optional[str] = None,
    department_id: Optional[int] = None,
    is_active: Optional[bool] = None,
    skip: int = 0,
    limit: int = 50,
) -> tuple[list[Category], int]:
    """List categories with optional search, department filter, status filter, and pagination."""
    base_stmt = select(Category)

    if is_active is not None:
        base_stmt = base_stmt.where(Category.is_active == is_active)

    if department_id is not None:
        base_stmt = base_stmt.where(Category.default_department_id == department_id)

    if search:
        pattern = f"%{search.strip()}%"
        base_stmt = base_stmt.where(Category.name.ilike(pattern))

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        base_stmt.options(joinedload(Category.default_department))
        .order_by(Category.id)
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).all())
    return items, total


def update_category(
    db: Session,
    category_id: int,
    payload: CategoryUpdateRequest,
) -> Category:
    """Update editable fields of an existing complaint category."""
    category = get_category_by_id(db, category_id)

    if payload.default_department_id is not None:
        _validate_department_for_category(db, payload.default_department_id)

    _check_category_uniqueness(
        db,
        name=payload.name,
        slug=payload.slug,
        exclude_id=category.id,
    )

    if payload.name is not None:
        category.name = payload.name
    if payload.slug is not None:
        category.slug = payload.slug
    if "description" in payload.model_fields_set:
        category.description = payload.description
    if payload.default_department_id is not None:
        category.default_department_id = payload.default_department_id
    if payload.default_sla_hours is not None:
        category.default_sla_hours = payload.default_sla_hours

    try:
        db.add(category)
        db.commit()
        db.refresh(category)
    except IntegrityError as exc:
        db.rollback()
        raise ConflictException("Category name or slug already exists.") from exc

    logger.info("Category updated (id=%s, name=%s)", category.id, category.name)
    return get_category_by_id(db, category.id)


def update_category_status(
    db: Session,
    category_id: int,
    is_active: bool,
) -> Category:
    """Activate or deactivate a complaint category while enforcing integrity rules."""
    category = get_category_by_id(db, category_id)

    if category.is_active == is_active:
        state_label = "active" if is_active else "inactive"
        raise AppException(f"Category is already {state_label}.")

    if is_active and (category.default_department is None or not category.default_department.is_active):
        raise AppException("Cannot activate a category whose default department is inactive.")

    category.is_active = is_active
    db.add(category)
    db.commit()
    db.refresh(category)

    logger.info("Category id=%s status updated to is_active=%s", category.id, is_active)
    return get_category_by_id(db, category.id)
