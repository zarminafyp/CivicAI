"""Citizen complaint submission, retrieval, and secure image upload endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, require_roles
from app.core.database import get_db
from app.models.enums import ComplaintStatus, UserRole
from app.models.user import User
from app.schemas.complaint import (
    ComplaintClassifyPreviewRequest,
    ComplaintClassifyPreviewResponse,
    ComplaintCreateRequest,
    ComplaintHistoryResponse,
    ComplaintReopenRequest,
    ComplaintResponse,
    ComplaintStatusUpdateRequest,
    PaginatedComplaintResponse,
)
from app.schemas.complaint_image import ComplaintImageResponse, ComplaintImageUploadResponse
from app.schemas.duplicate import (
    DuplicateMatchListResponse,
    DuplicateMatchResponse,
    DuplicateMatchReviewRequest,
)
from app.schemas.feedback import FeedbackCreateRequest, FeedbackResponse
from app.schemas.resolution import (
    ResolutionCreateRequest,
    ResolutionImageResponse,
    ResolutionImageUploadResponse,
    ResolutionResponse,
)
from app.services import (
    ai_duplicate_service,
    ai_text_service,
    complaint_service,
    feedback_service,
    image_service,
    resolution_service,
    workflow_service,
)

router = APIRouter(prefix="/complaints", tags=["Complaints & Images"])


@router.post(
    "/classify-preview",
    response_model=ComplaintClassifyPreviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Citizen: preview AI issue category suggestion before submitting",
)
def classify_complaint_preview(
    payload: ComplaintClassifyPreviewRequest,
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> ComplaintClassifyPreviewResponse:
    """Run read-only XLM-R classification preview without saving complaints or duplicates."""
    _ = current_citizen
    preview = ai_text_service.preview_complaint_classification(
        db=db,
        title=payload.title,
        description=payload.description,
    )
    return ComplaintClassifyPreviewResponse.model_validate(preview)


@router.post(
    "",
    response_model=ComplaintResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Citizen: submit a new complaint",
)
def submit_complaint(
    payload: ComplaintCreateRequest,
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> ComplaintResponse:
    """Create a complaint for the authenticated Citizen with GPS coordinates and tracking ID."""
    complaint = complaint_service.create_complaint(db, current_citizen, payload)
    return ComplaintResponse.model_validate(complaint)


@router.get(
    "/my",
    response_model=PaginatedComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Citizen: list own complaints",
)
def list_my_complaints(
    status_filter: Optional[ComplaintStatus] = Query(default=None, alias="status"),
    category_id: Optional[int] = Query(default=None, gt=0),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> PaginatedComplaintResponse:
    """List paginated complaints owned by the authenticated Citizen."""
    items, total = complaint_service.list_citizen_complaints(
        db=db,
        citizen_id=current_citizen.id,
        status_filter=status_filter,
        category_id=category_id,
        skip=skip,
        limit=limit,
    )
    return PaginatedComplaintResponse(
        items=[ComplaintResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/my/{complaint_id}",
    response_model=ComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Citizen: retrieve own complaint details",
)
def get_my_complaint(
    complaint_id: int,
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> ComplaintResponse:
    """Retrieve a single complaint belonging to the authenticated Citizen (404 otherwise)."""
    complaint = complaint_service.get_citizen_complaint_by_id(
        db=db,
        complaint_id=complaint_id,
        citizen_id=current_citizen.id,
    )
    return ComplaintResponse.model_validate(complaint)


@router.get(
    "/my/{complaint_id}/history",
    response_model=list[ComplaintHistoryResponse],
    status_code=status.HTTP_200_OK,
    summary="Citizen: track status and routing history of own complaint",
)
def get_my_complaint_history(
    complaint_id: int,
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> list[ComplaintHistoryResponse]:
    """Return chronological history for a complaint owned by the Citizen (404 otherwise)."""
    history = complaint_service.get_citizen_complaint_history(
        db=db,
        complaint_id=complaint_id,
        citizen_id=current_citizen.id,
    )
    return [
        ComplaintHistoryResponse.from_history_entry(entry, include_admin_remarks=False)
        for entry in history
    ]


@router.get(
    "/track/{tracking_id}",
    response_model=ComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Citizen: track own complaint using human-readable tracking ID",
)
def track_my_complaint_by_tracking_id(
    tracking_id: str,
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> ComplaintResponse:
    """Retrieve own complaint by tracking ID (privacy-safe 404 for missing/other users)."""
    complaint = complaint_service.get_citizen_complaint_by_tracking_id(
        db=db,
        tracking_id=tracking_id,
        citizen_id=current_citizen.id,
    )
    return ComplaintResponse.model_validate(complaint)


@router.post(
    "/my/{complaint_id}/feedback",
    response_model=FeedbackResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Citizen: submit rating and feedback for a resolved complaint",
)
def submit_complaint_feedback(
    complaint_id: int,
    payload: FeedbackCreateRequest,
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> FeedbackResponse:
    """Submit a 1-5 rating and optional comment for the latest resolution of own complaint."""
    feedback = feedback_service.submit_feedback(
        db=db,
        complaint_id=complaint_id,
        citizen=current_citizen,
        payload=payload,
    )
    return FeedbackResponse.model_validate(feedback)


@router.get(
    "/my/{complaint_id}/feedback",
    response_model=list[FeedbackResponse],
    status_code=status.HTTP_200_OK,
    summary="Citizen: list feedback history for own complaint",
)
def list_my_complaint_feedback(
    complaint_id: int,
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> list[FeedbackResponse]:
    """Retrieve feedback entries submitted by the authenticated Citizen for own complaint."""
    entries = feedback_service.list_feedback_for_citizen_complaint(
        db=db,
        complaint_id=complaint_id,
        citizen_id=current_citizen.id,
    )
    return [FeedbackResponse.model_validate(entry) for entry in entries]


@router.post(
    "/my/{complaint_id}/reopen",
    response_model=ComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Citizen: reopen a resolved complaint with a reason",
)
def reopen_my_complaint(
    complaint_id: int,
    payload: ComplaintReopenRequest,
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> ComplaintResponse:
    """Reopen a RESOLVED complaint owned by the Citizen while preserving prior records."""
    reopened = workflow_service.reopen_complaint(
        db=db,
        complaint_id=complaint_id,
        citizen=current_citizen,
        reason=payload.reason,
    )
    return ComplaintResponse.model_validate(reopened)


@router.get(
    "/assigned",
    response_model=PaginatedComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Officer: list complaints assigned to the logged-in officer",
)
def list_assigned_complaints(
    status_filter: Optional[ComplaintStatus] = Query(default=None, alias="status"),
    category_id: Optional[int] = Query(default=None, gt=0),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> PaginatedComplaintResponse:
    """List paginated complaints assigned directly to the authenticated Officer."""
    items, total = complaint_service.list_assigned_complaints_for_officer(
        db=db,
        officer=current_officer,
        status_filter=status_filter,
        category_id=category_id,
        skip=skip,
        limit=limit,
    )
    return PaginatedComplaintResponse(
        items=[ComplaintResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/assigned/{complaint_id}",
    response_model=ComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Officer: retrieve a complaint assigned to the logged-in officer",
)
def get_assigned_complaint(
    complaint_id: int,
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> ComplaintResponse:
    """Retrieve a complaint only if assigned to the requesting Officer (403 otherwise)."""
    complaint = complaint_service.get_assigned_complaint_for_officer(
        db=db,
        complaint_id=complaint_id,
        officer=current_officer,
    )
    return ComplaintResponse.model_validate(complaint)


@router.patch(
    "/assigned/{complaint_id}/status",
    response_model=ComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Officer: update status of an assigned complaint",
)
def officer_update_complaint_status(
    complaint_id: int,
    payload: ComplaintStatusUpdateRequest,
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> ComplaintResponse:
    """Transition an assigned complaint's status through allowed lifecycle states."""
    updated = workflow_service.update_complaint_status(
        db=db,
        complaint_id=complaint_id,
        new_status=payload.status,
        actor=current_officer,
        remarks=payload.remarks,
        expected_current_status=payload.expected_current_status,
    )
    return ComplaintResponse.model_validate(updated)


@router.post(
    "/assigned/{complaint_id}/resolve",
    response_model=ResolutionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Officer: submit formal resolution for an assigned complaint",
)
def officer_resolve_complaint(
    complaint_id: int,
    payload: ResolutionCreateRequest,
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> ResolutionResponse:
    """Create a Resolution record, mark complaint RESOLVED, and log history atomically."""
    resolution = resolution_service.submit_resolution(
        db=db,
        complaint_id=complaint_id,
        officer=current_officer,
        payload=payload,
    )
    return ResolutionResponse.model_validate(resolution)


@router.post(
    "/assigned/{complaint_id}/resolutions/{resolution_id}/images",
    response_model=ResolutionImageUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Officer: upload resolution evidence images",
)
async def upload_resolution_evidence_images(
    complaint_id: int,
    resolution_id: int,
    files: list[UploadFile] = File(..., description="One or more JPEG, PNG, or WEBP images"),
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> ResolutionImageUploadResponse:
    """Upload evidence images linked to an Officer's resolution (independent limit)."""
    created_images = await image_service.upload_resolution_images(
        db=db,
        complaint_id=complaint_id,
        resolution_id=resolution_id,
        officer=current_officer,
        files=files,
    )
    return ResolutionImageUploadResponse(
        complaint_id=complaint_id,
        resolution_id=resolution_id,
        uploaded_count=len(created_images),
        images=[ResolutionImageResponse.model_validate(img) for img in created_images],
    )


@router.get(
    "/department",
    response_model=PaginatedComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Officer: list complaints routed to own department",
)
def list_department_complaints(
    status_filter: Optional[ComplaintStatus] = Query(default=None, alias="status"),
    category_id: Optional[int] = Query(default=None, gt=0),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> PaginatedComplaintResponse:
    """List paginated complaints assigned to the authenticated Officer's department."""
    items, total = complaint_service.list_department_complaints_for_officer(
        db=db,
        officer=current_officer,
        status_filter=status_filter,
        category_id=category_id,
        skip=skip,
        limit=limit,
    )
    return PaginatedComplaintResponse(
        items=[ComplaintResponse.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/department/{complaint_id}",
    response_model=ComplaintResponse,
    status_code=status.HTTP_200_OK,
    summary="Officer: retrieve a complaint in own department",
)
def get_department_complaint(
    complaint_id: int,
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> ComplaintResponse:
    """Retrieve a single complaint routed to the Officer's department (403 for other depts)."""
    complaint = complaint_service.get_department_complaint_for_officer(
        db=db,
        complaint_id=complaint_id,
        officer=current_officer,
    )
    return ComplaintResponse.model_validate(complaint)


@router.get(
    "/department/{complaint_id}/history",
    response_model=list[ComplaintHistoryResponse],
    status_code=status.HTTP_200_OK,
    summary="Officer: view complaint history in own department",
)
def get_department_complaint_history(
    complaint_id: int,
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> list[ComplaintHistoryResponse]:
    """Retrieve chronological history for a complaint in the Officer's department."""
    history = complaint_service.get_department_complaint_history_for_officer(
        db=db,
        complaint_id=complaint_id,
        officer=current_officer,
    )
    return [
        ComplaintHistoryResponse.from_history_entry(entry, include_admin_remarks=False)
        for entry in history
    ]


@router.get(
    "/department/{complaint_id}/duplicates",
    response_model=DuplicateMatchListResponse,
    status_code=status.HTTP_200_OK,
    summary="Officer: list AI duplicate suggestions for a complaint in own department",
)
def list_department_complaint_duplicates(
    complaint_id: int,
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> DuplicateMatchListResponse:
    """List flagged duplicate candidates requiring human review in the Officer's department."""
    complaint, matches = ai_duplicate_service.list_duplicate_matches_for_complaint(
        db=db,
        complaint_id=complaint_id,
        actor=current_officer,
    )
    return ai_duplicate_service.serialize_duplicate_match_list(complaint, matches)


@router.patch(
    "/department/{complaint_id}/duplicates/{match_id}/review",
    response_model=DuplicateMatchResponse,
    status_code=status.HTTP_200_OK,
    summary="Officer: confirm or dismiss a flagged duplicate suggestion",
)
def review_department_complaint_duplicate(
    complaint_id: int,
    match_id: int,
    payload: DuplicateMatchReviewRequest,
    current_officer: User = Depends(require_roles(UserRole.OFFICER)),
    db: Session = Depends(get_db),
) -> DuplicateMatchResponse:
    """Record human Officer review on a duplicate suggestion without auto-merging."""
    complaint, match_row = ai_duplicate_service.review_duplicate_match(
        db=db,
        complaint_id=complaint_id,
        match_id=match_id,
        review_status=payload.review_status,
        reviewer=current_officer,
    )
    return ai_duplicate_service.serialize_duplicate_match(complaint, match_row)


@router.post(
    "/{complaint_id}/images",
    response_model=ComplaintImageUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Citizen: upload images to own complaint",
)
async def upload_complaint_images(
    complaint_id: int,
    files: list[UploadFile] = File(..., description="One or more JPEG, PNG, or WEBP images"),
    current_citizen: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> ComplaintImageUploadResponse:
    """Validate and upload up to the configured limit of images for a Citizen's own complaint."""
    created_images = await image_service.upload_complaint_images(
        db=db,
        complaint_id=complaint_id,
        citizen=current_citizen,
        files=files,
    )
    return ComplaintImageUploadResponse(
        complaint_id=complaint_id,
        uploaded_count=len(created_images),
        images=[ComplaintImageResponse.model_validate(img) for img in created_images],
    )


@router.get(
    "/{complaint_id}/images",
    response_model=list[ComplaintImageResponse],
    status_code=status.HTTP_200_OK,
    summary="Owner/Admin: list complaint image metadata",
)
def list_complaint_images(
    complaint_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ComplaintImageResponse]:
    """List safe image metadata for a complaint owned by the user (or any complaint for Admin)."""
    images = image_service.list_complaint_images(
        db=db,
        complaint_id=complaint_id,
        current_user=current_user,
    )
    return [ComplaintImageResponse.model_validate(img) for img in images]


@router.get(
    "/{complaint_id}/images/{image_id}",
    status_code=status.HTTP_200_OK,
    summary="Owner/Admin: securely download/view a complaint image",
)
def download_complaint_image(
    complaint_id: int,
    image_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Stream an image file securely to the complaint owner or an Admin without exposing paths."""
    file_path, content_type, original_filename = image_service.get_complaint_image_file(
        db=db,
        complaint_id=complaint_id,
        image_id=image_id,
        current_user=current_user,
    )
    return FileResponse(
        path=file_path,
        media_type=content_type,
        filename=original_filename,
        content_disposition_type="inline",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get(
    "/{complaint_id}/resolutions",
    response_model=list[ResolutionResponse],
    status_code=status.HTTP_200_OK,
    summary="Owner/Dept Officer/Admin: list resolutions for a complaint",
)
def list_complaint_resolutions(
    complaint_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ResolutionResponse]:
    """List formal resolutions and evidence metadata for an accessible complaint."""
    resolutions = resolution_service.list_resolutions_for_complaint(
        db=db,
        complaint_id=complaint_id,
        current_user=current_user,
    )
    return [ResolutionResponse.model_validate(res) for res in resolutions]


@router.get(
    "/{complaint_id}/resolutions/{resolution_id}/images",
    response_model=list[ResolutionImageResponse],
    status_code=status.HTTP_200_OK,
    summary="Owner/Dept Officer/Admin: list resolution evidence image metadata",
)
def list_resolution_evidence_images(
    complaint_id: int,
    resolution_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ResolutionImageResponse]:
    """List resolution evidence metadata for authorized users without exposing server paths."""
    images = image_service.list_resolution_images(
        db=db,
        complaint_id=complaint_id,
        resolution_id=resolution_id,
        current_user=current_user,
    )
    return [ResolutionImageResponse.model_validate(img) for img in images]


@router.get(
    "/{complaint_id}/resolutions/{resolution_id}/images/{image_id}",
    status_code=status.HTTP_200_OK,
    summary="Owner/Dept Officer/Admin: securely download/view resolution evidence image",
)
def download_resolution_evidence_image(
    complaint_id: int,
    resolution_id: int,
    image_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Stream a resolution evidence image securely to authorized users."""
    file_path, content_type, original_filename = image_service.get_resolution_image_file(
        db=db,
        complaint_id=complaint_id,
        resolution_id=resolution_id,
        image_id=image_id,
        current_user=current_user,
    )
    return FileResponse(
        path=file_path,
        media_type=content_type,
        filename=original_filename,
        content_disposition_type="inline",
        headers={"X-Content-Type-Options": "nosniff"},
    )
