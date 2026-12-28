"""Department management endpoints (Admin CRUD + Authenticated active listing)."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, require_roles
from app.core.database import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.department import (
    DepartmentCreateRequest,
    DepartmentResponse,
    DepartmentStatusUpdateRequest,
    DepartmentUpdateRequest,
    PaginatedDepartmentResponse,
)
from app.services import department_service

router = APIRouter(tags=["Departments"])


@router.post(
    "/admin/departments",
    response_model=DepartmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Admin: create a new department",
)
def admin_create_department(
    payload: DepartmentCreateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DepartmentResponse:
    """Create a new government department; Admin role required."""
    department = department_service.create_department(db, payload)
    return DepartmentResponse.model_validate(department)


@router.get(
    "/admin/departments",
    response_model=PaginatedDepartmentResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list all departments with search and filters",
)
def admin_list_departments(
    search: Optional[str] = Query(default=None, max_length=120),
    is_active: Optional[bool] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedDepartmentResponse:
    """List all departments with pagination, search, and active-status filtering."""
    items, total = department_service.list_departments(
        db=db,
        search=search,
        is_active=is_active,
        skip=skip,
        limit=limit,
    )
    return PaginatedDepartmentResponse(
        items=[DepartmentResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/admin/departments/{department_id}",
    response_model=DepartmentResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: get department by ID",
)
def admin_get_department(
    department_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DepartmentResponse:
    """Retrieve a single department by ID; Admin role required."""
    department = department_service.get_department_by_id(db, department_id)
    return DepartmentResponse.model_validate(department)


@router.patch(
    "/admin/departments/{department_id}",
    response_model=DepartmentResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: update department details",
)
def admin_update_department(
    department_id: int,
    payload: DepartmentUpdateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DepartmentResponse:
    """Update department name, code, or description; Admin role required."""
    department = department_service.update_department(db, department_id, payload)
    return DepartmentResponse.model_validate(department)


@router.patch(
    "/admin/departments/{department_id}/status",
    response_model=DepartmentResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: activate or deactivate a department",
)
def admin_update_department_status(
    department_id: int,
    payload: DepartmentStatusUpdateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DepartmentResponse:
    """Activate or deactivate a department without deleting historical records."""
    department = department_service.update_department_status(
        db=db,
        department_id=department_id,
        is_active=payload.is_active,
    )
    return DepartmentResponse.model_validate(department)


@router.get(
    "/departments",
    response_model=PaginatedDepartmentResponse,
    status_code=status.HTTP_200_OK,
    summary="List active departments",
)
def list_active_departments(
    search: Optional[str] = Query(default=None, max_length=120),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedDepartmentResponse:
    """Return active departments for authenticated users."""
    items, total = department_service.list_departments(
        db=db,
        search=search,
        is_active=True,
        skip=skip,
        limit=limit,
    )
    return PaginatedDepartmentResponse(
        items=[DepartmentResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )
