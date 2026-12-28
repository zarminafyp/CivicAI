"""Admin endpoints for managing Officer accounts and department associations."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.core.database import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.officer import (
    OfficerCreateRequest,
    OfficerResponse,
    OfficerStatusUpdateRequest,
    OfficerUpdateRequest,
    PaginatedOfficerResponse,
)
from app.services import officer_service

router = APIRouter(prefix="/admin/officers", tags=["Admin Officer Management"])


@router.post(
    "",
    response_model=OfficerResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Admin: create an officer account",
)
def admin_create_officer(
    payload: OfficerCreateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> OfficerResponse:
    """Create a new Officer assigned to an active department; Admin role required."""
    officer = officer_service.create_officer(db, payload)
    return OfficerResponse.model_validate(officer)


@router.get(
    "",
    response_model=PaginatedOfficerResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list officers with filters and pagination",
)
def admin_list_officers(
    department_id: Optional[int] = Query(default=None, gt=0),
    is_active: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=150),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedOfficerResponse:
    """List officers filtered by department, active status, or search query; Admin only."""
    items, total = officer_service.list_officers(
        db=db,
        department_id=department_id,
        is_active=is_active,
        search=search,
        skip=skip,
        limit=limit,
    )
    return PaginatedOfficerResponse(
        items=[OfficerResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/{officer_id}",
    response_model=OfficerResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: get officer by ID",
)
def admin_get_officer(
    officer_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> OfficerResponse:
    """Retrieve an Officer's details and department association; Admin only."""
    officer = officer_service.get_officer_by_id(db, officer_id)
    return OfficerResponse.model_validate(officer)


@router.patch(
    "/{officer_id}",
    response_model=OfficerResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: update officer details or department",
)
def admin_update_officer(
    officer_id: int,
    payload: OfficerUpdateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> OfficerResponse:
    """Update Officer profile details or department association; Admin only."""
    officer = officer_service.update_officer(db, officer_id, payload)
    return OfficerResponse.model_validate(officer)


@router.patch(
    "/{officer_id}/status",
    response_model=OfficerResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: activate or deactivate an officer",
)
def admin_update_officer_status(
    officer_id: int,
    payload: OfficerStatusUpdateRequest,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> OfficerResponse:
    """Activate or deactivate an Officer account; Admin only."""
    officer = officer_service.update_officer_status(db, officer_id, payload.is_active)
    return OfficerResponse.model_validate(officer)
