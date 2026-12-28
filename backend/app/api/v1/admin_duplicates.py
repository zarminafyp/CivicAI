"""Admin global duplicate review queue endpoint."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.core.database import get_db
from app.models.enums import DuplicateReviewStatus, UserRole
from app.models.user import User
from app.schemas.duplicate import PaginatedGlobalDuplicateQueueResponse
from app.services import ai_duplicate_service

router = APIRouter(prefix="/admin/duplicates", tags=["Admin Duplicate Queue"])


@router.get(
    "",
    response_model=PaginatedGlobalDuplicateQueueResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list paginated global duplicate complaint review queue",
)
def admin_list_global_duplicates(
    review_status: Optional[DuplicateReviewStatus] = Query(default=None),
    department_id: Optional[int] = Query(default=None, gt=0),
    category_id: Optional[int] = Query(default=None, gt=0),
    date_uncertain: Optional[bool] = Query(default=None),
    min_similarity: Optional[float] = Query(default=None, ge=-1.0, le=1.0),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedGlobalDuplicateQueueResponse:
    """List duplicate candidates across all departments requiring human review; Admin only."""
    items, total = ai_duplicate_service.list_global_duplicate_queue(
        db=db,
        review_status=review_status,
        department_id=department_id,
        category_id=category_id,
        date_uncertain=date_uncertain,
        min_similarity=min_similarity,
        skip=skip,
        limit=limit,
    )
    return PaginatedGlobalDuplicateQueueResponse(
        items=items,
        total=total,
        skip=skip,
        limit=limit,
    )
