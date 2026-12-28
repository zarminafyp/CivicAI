"""Admin endpoints for cross-department complaint oversight and department reassignment."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.core.database import get_db
from app.models.enums import ComplaintStatus, PriorityLevel, UserRole
from app.models.user import User
from app.schemas.complaint import (
    AdminComplaintResponse,
    ComplaintAssignmentResponse,
    ComplaintDepartmentReassignRequest,
    ComplaintDepartmentReviewRequest,
    ComplaintHistoryResponse,
    ComplaintOfficerAssignRequest,
    ComplaintPriorityOverrideRequest,
    ComplaintStatusUpdateRequest,
    EscalationSummaryResponse,
    PaginatedAdminComplaintResponse,
)
from app.schemas.duplicate import (
    DuplicateMatchListResponse,
    DuplicateMatchResponse,
    DuplicateMatchReviewRequest,
)
from app.schemas.feedback import AdminFeedbackResponse
from app.services import (
    ai_duplicate_service,
    complaint_service,
    feedback_service,
    routing_service,
    sla_service,
    workflow_service,
)

router = APIRouter(prefix="/admin/complaints", tags=["Admin Complaint Routing"])


@router.get(
    "",
    response_model=PaginatedAdminComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list complaints across all departments",
)
def admin_list_complaints(
    department_id: Optional[int] = Query(default=None, gt=0),
    status_filter: Optional[ComplaintStatus] = Query(default=None, alias="status"),
    category_id: Optional[int] = Query(default=None, gt=0),
    search: Optional[str] = Query(default=None, max_length=200),
    priority: Optional[PriorityLevel] = Query(default=None),
    is_escalated: Optional[bool] = Query(default=None),
    assigned_officer_id: Optional[int] = Query(default=None, gt=0),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedAdminComplaintResponse:
    """List complaints across all departments with optional search and filters; Admin role required."""
    items, total = complaint_service.admin_list_complaints(
        db=db,
        department_id=department_id,
        status_filter=status_filter,
        category_id=category_id,
        search=search,
        priority=priority,
        is_escalated=is_escalated,
        assigned_officer_id=assigned_officer_id,
        start_date=start_date,
        end_date=end_date,
        skip=skip,
        limit=limit,
    )
    return PaginatedAdminComplaintResponse(
        items=[AdminComplaintResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/overdue",
    response_model=PaginatedAdminComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list overdue non-terminal complaints",
)
def admin_list_overdue_complaints(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedAdminComplaintResponse:
    """List overdue non-terminal complaints ordered oldest SLA deadline first; Admin only."""
    items, total = sla_service.get_overdue_complaints(db=db, skip=skip, limit=limit)
    return PaginatedAdminComplaintResponse(
        items=[AdminComplaintResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.post(
    "/escalate-overdue",
    response_model=EscalationSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: escalate all eligible overdue complaints",
)
def admin_escalate_overdue_complaints(
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> EscalationSummaryResponse:
    """Idempotently escalate all eligible overdue non-terminal complaints; Admin only."""
    summary = sla_service.escalate_overdue_complaints(db=db, actor_id=admin_user.id)
    return EscalationSummaryResponse(**summary)


@router.get(
    "/{complaint_id}",
    response_model=AdminComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: get complaint by ID",
)
def admin_get_complaint(
    complaint_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminComplaintResponse:
    """Retrieve any complaint across departments; Admin role required."""
    complaint = complaint_service.admin_get_complaint_by_id(db, complaint_id)
    return AdminComplaintResponse.model_validate(complaint)


@router.patch(
    "/{complaint_id}/priority",
    response_model=AdminComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: override complaint priority with reason",
)
def admin_override_complaint_priority(
    complaint_id: int,
    payload: ComplaintPriorityOverrideRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminComplaintResponse:
    """Override a complaint's final priority while preserving AI suggestion and logging history."""
    updated = sla_service.override_complaint_priority(
        db=db,
        complaint_id=complaint_id,
        priority=payload.priority,
        reason=payload.reason,
        admin_user=admin_user,
    )
    return AdminComplaintResponse.model_validate(updated)


@router.patch(
    "/{complaint_id}/department",
    response_model=AdminComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: reassign complaint to another active department",
)
def admin_reassign_complaint_department(
    complaint_id: int,
    payload: ComplaintDepartmentReassignRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminComplaintResponse:
    """Reassign a complaint's department while preserving full assignment and audit history."""
    updated = routing_service.reassign_complaint_department(
        db=db,
        complaint_id=complaint_id,
        new_department_id=payload.department_id,
        admin_user=admin_user,
        reason=payload.reason,
    )
    return AdminComplaintResponse.model_validate(updated)


@router.post(
    "/{complaint_id}/department-review",
    response_model=AdminComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: confirm or correct AI-routed department with audit remarks",
)
def admin_review_complaint_department(
    complaint_id: int,
    payload: ComplaintDepartmentReviewRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminComplaintResponse:
    """Confirm or reassign a complaint's department after AI review, recording audit metadata."""
    updated = routing_service.review_complaint_department(
        db=db,
        complaint_id=complaint_id,
        department_id=payload.department_id,
        admin_user=admin_user,
        reason=payload.reason,
    )
    return AdminComplaintResponse.model_validate(updated)


@router.get(
    "/{complaint_id}/assignments",
    response_model=list[ComplaintAssignmentResponse],
    status_code=status.HTTP_200_OK,
    summary="Admin: view department and officer assignment history for a complaint",
)
def admin_list_complaint_assignments(
    complaint_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> list[ComplaintAssignmentResponse]:
    """Retrieve chronological assignment records for a complaint; Admin only."""
    assignments = routing_service.list_complaint_assignments(db, complaint_id)
    return [ComplaintAssignmentResponse.model_validate(a) for a in assignments]


@router.patch(
    "/{complaint_id}/officer",
    response_model=AdminComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: assign or reassign complaint to an eligible officer",
)
def admin_assign_complaint_officer(
    complaint_id: int,
    payload: ComplaintOfficerAssignRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminComplaintResponse:
    """Assign a complaint to an active Officer belonging to the complaint's current department."""
    updated = routing_service.assign_complaint_to_officer(
        db=db,
        complaint_id=complaint_id,
        officer_id=payload.officer_id,
        admin_user=admin_user,
        reason=payload.reason,
    )
    return AdminComplaintResponse.model_validate(updated)


@router.patch(
    "/{complaint_id}/status",
    response_model=AdminComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: update complaint status across departments",
)
def admin_update_complaint_status(
    complaint_id: int,
    payload: ComplaintStatusUpdateRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminComplaintResponse:
    """Transition a complaint's status following lifecycle validation rules; Admin only."""
    updated = workflow_service.update_complaint_status(
        db=db,
        complaint_id=complaint_id,
        new_status=payload.status,
        actor=admin_user,
        remarks=payload.remarks,
        expected_current_status=payload.expected_current_status,
    )
    return AdminComplaintResponse.model_validate(updated)


@router.get(
    "/{complaint_id}/history",
    response_model=list[ComplaintHistoryResponse],
    status_code=status.HTTP_200_OK,
    summary="Admin: view full complaint history",
)
def admin_get_complaint_history(
    complaint_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> list[ComplaintHistoryResponse]:
    """Retrieve chronological status and assignment history for any complaint; Admin only."""
    history = complaint_service.admin_get_complaint_history(db, complaint_id)
    return [
        ComplaintHistoryResponse.from_history_entry(entry, include_admin_remarks=True)
        for entry in history
    ]


@router.get(
    "/{complaint_id}/duplicates",
    response_model=DuplicateMatchListResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: list AI duplicate suggestions for any complaint",
)
def admin_list_complaint_duplicates(
    complaint_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DuplicateMatchListResponse:
    """List flagged duplicate candidates and incident_date review metadata; Admin only."""
    complaint, matches = ai_duplicate_service.list_duplicate_matches_for_complaint(
        db=db,
        complaint_id=complaint_id,
        actor=_admin_user,
    )
    return ai_duplicate_service.serialize_duplicate_match_list(complaint, matches)


@router.patch(
    "/{complaint_id}/duplicates/{match_id}/review",
    response_model=DuplicateMatchResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin: confirm or dismiss a flagged duplicate suggestion",
)
def admin_review_complaint_duplicate(
    complaint_id: int,
    match_id: int,
    payload: DuplicateMatchReviewRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DuplicateMatchResponse:
    """Record human Admin review on a duplicate suggestion without auto-merging."""
    complaint, match_row = ai_duplicate_service.review_duplicate_match(
        db=db,
        complaint_id=complaint_id,
        match_id=match_id,
        review_status=payload.review_status,
        reviewer=admin_user,
    )
    return ai_duplicate_service.serialize_duplicate_match(complaint, match_row)


@router.get(
    "/{complaint_id}/feedback",
    response_model=list[AdminFeedbackResponse],
    status_code=status.HTTP_200_OK,
    summary="Admin: view citizen feedback history for any complaint",
)
def admin_get_complaint_feedback(
    complaint_id: int,
    _admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> list[AdminFeedbackResponse]:
    """Retrieve citizen feedback records for any complaint; Admin only."""
    return feedback_service.admin_list_feedback_for_complaint(db, complaint_id)
