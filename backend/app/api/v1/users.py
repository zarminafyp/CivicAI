"""Role-protected user and staff management endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.core.database import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.user import (
    AdminCreateUserRequest,
    AdminUserStatusUpdateRequest,
    AdminUserUpdateRequest,
    OfficerDepartmentContextResponse,
    PaginatedUserResponse,
    UserResponse,
)
from app.services import user_service

router = APIRouter(tags=["Users & Role Access"])


@router.get(
    "/users/citizen/profile",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Citizen-only profile endpoint",
)
def get_citizen_profile(
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
) -> UserResponse:
    """Return profile details restricted strictly to Citizen accounts."""
    return UserResponse.model_validate(current_user)


@router.get(
    "/users/officer/department",
    response_model=OfficerDepartmentContextResponse,
    status_code=status.HTTP_200_OK,
    summary="Officer/Admin department context endpoint",
)
def get_officer_department_context(
    current_user: User = Depends(require_roles(UserRole.OFFICER, UserRole.ADMIN)),
) -> OfficerDepartmentContextResponse:
    """Return assigned department metadata for Officers and Admins."""
    dept = current_user.department
    return OfficerDepartmentContextResponse(
        user_id=current_user.id,
        role=current_user.role,
        department_id=current_user.department_id,
        department_name=dept.name if dept else None,
        department_code=dept.code if dept else None,
    )


@router.post(
    "/admin/users",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Admin: create an officer, admin, or citizen user",
)
def admin_create_user(
    payload: AdminCreateUserRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Create a staff (Officer/Admin) or Citizen user account; Admin role required."""
    created_user = user_service.admin_create_user(db, payload)
    return UserResponse.model_validate(created_user)


@router.get(
    "/admin/users",
    response_model=PaginatedUserResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list system users with search, filtering, and pagination",
)
def admin_list_users(
    role: Optional[UserRole] = Query(default=None),
    department_id: Optional[int] = Query(default=None, gt=0),
    is_active: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=150),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedUserResponse:
    """List users filtered by optional role, department, status, or search; Admin role required."""
    items, total = user_service.admin_list_users(
        db=db,
        role=role,
        department_id=department_id,
        is_active=is_active,
        search=search,
        skip=skip,
        limit=limit,
    )
    return PaginatedUserResponse(
        items=[UserResponse.model_validate(u) for u in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/admin/users/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: get user by ID",
)
def admin_get_user(
    user_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Retrieve a single user's details; Admin role required."""
    user = user_service.admin_get_user_by_id(db, user_id)
    return UserResponse.model_validate(user)


@router.patch(
    "/admin/users/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: safely update user details or active status",
)
def admin_update_user(
    user_id: int,
    payload: AdminUserUpdateRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Update safe editable user fields (disallows password changes and role escalation)."""
    updated = user_service.admin_update_user(
        db=db,
        target_user_id=user_id,
        payload=payload,
        acting_admin=admin_user,
    )
    return UserResponse.model_validate(updated)


@router.patch(
    "/admin/users/{user_id}/status",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: activate or deactivate a user account",
)
def admin_update_user_status(
    user_id: int,
    payload: AdminUserStatusUpdateRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Enable or disable a user account; Admin role required."""
    updated = user_service.admin_update_user_status(
        db=db,
        target_user_id=user_id,
        is_active=payload.is_active,
        acting_admin=admin_user,
    )
    return UserResponse.model_validate(updated)
