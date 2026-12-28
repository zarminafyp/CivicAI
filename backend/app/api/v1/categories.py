"""Configurable complaint category endpoints (Admin CRUD + Authenticated active listing)."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, require_roles
from app.core.database import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.category import (
    CategoryCreateRequest,
    CategoryResponse,
    CategoryStatusUpdateRequest,
    CategoryUpdateRequest,
    PaginatedCategoryResponse,
)
from app.services import category_service

router = APIRouter(tags=["Categories"])


@router.post(
    "/admin/categories",
    response_model=CategoryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Admin: create a new complaint category",
)
def admin_create_category(
    payload: CategoryCreateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> CategoryResponse:
    """Create a new configurable complaint category; Admin role required."""
    category = category_service.create_category(db, payload)
    return CategoryResponse.model_validate(category)


@router.get(
    "/admin/categories",
    response_model=PaginatedCategoryResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list all complaint categories with search and filters",
)
def admin_list_categories(
    search: Optional[str] = Query(default=None, max_length=100),
    department_id: Optional[int] = Query(default=None, gt=0),
    is_active: Optional[bool] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedCategoryResponse:
    """List all categories with pagination, search, department, and status filtering."""
    items, total = category_service.list_categories(
        db=db,
        search=search,
        department_id=department_id,
        is_active=is_active,
        skip=skip,
        limit=limit,
    )
    return PaginatedCategoryResponse(
        items=[CategoryResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/admin/categories/{category_id}",
    response_model=CategoryResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: get complaint category by ID",
)
def admin_get_category(
    category_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> CategoryResponse:
    """Retrieve a complaint category by ID; Admin role required."""
    category = category_service.get_category_by_id(db, category_id)
    return CategoryResponse.model_validate(category)


@router.patch(
    "/admin/categories/{category_id}",
    response_model=CategoryResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: update complaint category details",
)
def admin_update_category(
    category_id: int,
    payload: CategoryUpdateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> CategoryResponse:
    """Update category name, description, department mapping, or SLA; Admin role required."""
    category = category_service.update_category(db, category_id, payload)
    return CategoryResponse.model_validate(category)


@router.patch(
    "/admin/categories/{category_id}/status",
    response_model=CategoryResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: activate or deactivate a complaint category",
)
def admin_update_category_status(
    category_id: int,
    payload: CategoryStatusUpdateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> CategoryResponse:
    """Activate or deactivate a complaint category without deleting historical records."""
    category = category_service.update_category_status(
        db=db,
        category_id=category_id,
        is_active=payload.is_active,
    )
    return CategoryResponse.model_validate(category)


@router.get(
    "/categories",
    response_model=PaginatedCategoryResponse,
    status_code=status.HTTP_200_OK,
    summary="List active complaint categories",
)
def list_active_categories(
    department_id: Optional[int] = Query(default=None, gt=0),
    search: Optional[str] = Query(default=None, max_length=100),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedCategoryResponse:
    """Return active categories with default department info for authenticated users."""
    items, total = category_service.list_categories(
        db=db,
        search=search,
        department_id=department_id,
        is_active=True,
        skip=skip,
        limit=limit,
    )
    return PaginatedCategoryResponse(
        items=[CategoryResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )
