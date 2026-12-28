"""Orchestration, date-conflict safety, savepoint persistence, and review for duplicate detection."""

import logging
import math
from datetime import date, datetime, timedelta, timezone
from typing import Any, Optional

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, aliased, joinedload

from app.ai.placeholders.duplicate_detector import detect_duplicates_placeholder
from app.ai.providers.st_duplicate_detector import (
    DEFAULT_DUPLICATE_MODEL_VERSION,
    REAL_DUPLICATE_MODEL_NAME,
    detect_duplicates_v21,
    format_complaint_text,
)
from app.ai.schemas import AIProviderUnavailableError, DuplicateDetectionResult
from app.core.config import settings
from app.core.exceptions import AppException, ForbiddenException, NotFoundException
from app.models.ai_analysis import AIAnalysis
from app.schemas.duplicate import (
    DuplicateCandidateSummary,
    DuplicateDateAssessment,
    DuplicateMatchListResponse,
    DuplicateMatchResponse,
    GlobalDuplicateQueueItem,
)
from app.models.complaint import Complaint
from app.models.duplicate_match import DuplicateMatch
from app.models.enums import (
    AIAnalysisStatus,
    AITaskType,
    ComplaintStatus,
    DuplicateReviewStatus,
    UserRole,
)
from app.models.user import User

logger = logging.getLogger(__name__)
_EARTH_RADIUS_KM = 6371.0088


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance in kilometres between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * (math.sin(d_lambda / 2.0) ** 2)
    )
    return 2.0 * _EARTH_RADIUS_KM * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def evaluate_date_safety(
    source_incident_date: Optional[date],
    candidate_incident_date: Optional[date],
    conflict_window_days: int = 0,
) -> tuple[bool, str, Optional[int]]:
    """Evaluate structured incident_date safety rules without ever falling back to created_at.

    Returns (allow_flagging, decision_code, day_difference).
    """
    if source_incident_date is not None and candidate_incident_date is not None:
        diff_days = abs((source_incident_date - candidate_incident_date).days)
        if diff_days > conflict_window_days:
            return False, "date_conflict_suppressed", diff_days
        return True, "matching_incident_date", diff_days

    return True, "uncertain_missing_incident_date_requires_human_review", None


def compute_date_assessment(
    source_incident_date: Optional[date],
    matched_incident_date: Optional[date],
    conflict_window_days: Optional[int] = None,
) -> dict[str, Any]:
    """Build structured incident-date comparison metadata for officer/admin duplicate review."""
    window = (
        settings.AI_DUPLICATE_DATE_CONFLICT_DAYS
        if conflict_window_days is None
        else conflict_window_days
    )
    allow_flagging, decision, diff_days = evaluate_date_safety(
        source_incident_date,
        matched_incident_date,
        conflict_window_days=window,
    )
    return {
        "source_incident_date": source_incident_date,
        "matched_incident_date": matched_incident_date,
        "date_diff_days": diff_days,
        "date_safety_decision": decision,
        "requires_human_review": True,
        "date_uncertain": not (source_incident_date is not None and matched_incident_date is not None),
        "within_conflict_window": allow_flagging,
    }


def _sanitize_inference_error(exc: Exception) -> str:
    """Return a concise public-safe error summary without paths or tracebacks."""
    if isinstance(exc, AIProviderUnavailableError):
        return "AI duplicate detection model is currently unavailable."
    return "AI duplicate detection failed during inference."


def _fetch_bounded_candidates(db: Session, complaint: Complaint) -> list[Complaint]:
    """Retrieve bounded recent non-rejected complaints eligible for duplicate comparison."""
    cutoff_utc = datetime.now(timezone.utc) - timedelta(days=settings.AI_DUPLICATE_LOOKBACK_DAYS)
    stmt = select(Complaint).where(
        Complaint.id != complaint.id,
        Complaint.status != ComplaintStatus.REJECTED_BY_OFFICER,
        Complaint.created_at >= cutoff_utc,
    )
    if settings.AI_DUPLICATE_SAME_CATEGORY_ONLY:
        stmt = stmt.where(Complaint.category_id == complaint.category_id)

    stmt = stmt.order_by(Complaint.created_at.desc(), Complaint.id.desc()).limit(
        settings.AI_DUPLICATE_MAX_CANDIDATES
    )
    candidates = list(db.scalars(stmt).all())

    max_dist_km = settings.AI_DUPLICATE_MAX_DISTANCE_KM
    if max_dist_km is not None:
        candidates = [
            cand
            for cand in candidates
            if _haversine_km(complaint.latitude, complaint.longitude, cand.latitude, cand.longitude)
            <= max_dist_km
        ]
    return candidates


def _run_real_inference_safely(
    source_text: str,
    candidate_inputs: list[tuple[int, str]],
) -> DuplicateDetectionResult:
    """Execute trained Sentence Transformer v2.1 inference safely without raising to callers."""
    try:
        return detect_duplicates_v21(
            source_text=source_text,
            candidates=candidate_inputs,
            model_path=settings.AI_DUPLICATE_MODEL_PATH,
            max_length=settings.AI_DUPLICATE_MAX_LENGTH,
        )
    except Exception as exc:
        logger.warning("Sentence Transformer v2.1 duplicate detection failed: %s", type(exc).__name__)
        return DuplicateDetectionResult(
            status=AIAnalysisStatus.FAILED,
            is_placeholder=False,
            model_name=REAL_DUPLICATE_MODEL_NAME,
            model_version=DEFAULT_DUPLICATE_MODEL_VERSION,
            scores=[],
            details={
                "mode": "real",
                "is_trained_model": True,
                "max_seq_length": settings.AI_DUPLICATE_MAX_LENGTH,
            },
            error_message=_sanitize_inference_error(exc),
        )


def detect_and_record_duplicates(
    db: Session,
    complaint: Complaint,
) -> Optional[AIAnalysis]:
    """Run duplicate detection post-commit and persist DuplicateMatch + audit safely.

    Never automatically merges, deletes, or changes complaint records.
    """
    mode = settings.AI_DUPLICATE_MODE
    if mode == "off":
        logger.debug(
            "Skipping AI duplicate detection because AI_DUPLICATE_MODE='off' (complaint_id=%s)",
            complaint.id,
        )
        return None

    source_text = format_complaint_text(complaint.title, complaint.description)
    if mode == "placeholder":
        detect_duplicates_placeholder(source_text=source_text, candidates=[])
        logger.debug(
            "AI_DUPLICATE_MODE='placeholder' active (complaint_id=%s); no synthetic matches created.",
            complaint.id,
        )
        return None

    complaint_id = complaint.id
    candidates = _fetch_bounded_candidates(db, complaint)
    conflict_window_days = settings.AI_DUPLICATE_DATE_CONFLICT_DAYS

    eligible_candidates: list[tuple[Complaint, str]] = []
    date_conflicts_skipped: list[dict[str, Any]] = []

    for cand in candidates:
        allow_flagging, decision, diff_days = evaluate_date_safety(
            complaint.incident_date,
            cand.incident_date,
            conflict_window_days=conflict_window_days,
        )
        if not allow_flagging:
            date_conflicts_skipped.append(
                {
                    "matched_complaint_id": cand.id,
                    "source_incident_date": complaint.incident_date.isoformat()
                    if complaint.incident_date
                    else None,
                    "matched_incident_date": cand.incident_date.isoformat()
                    if cand.incident_date
                    else None,
                    "date_diff_days": diff_days,
                    "decision": decision,
                }
            )
            continue
        eligible_candidates.append((cand, decision))

    candidate_inputs = [
        (cand.id, format_complaint_text(cand.title, cand.description))
        for cand, _ in eligible_candidates
    ]
    decision_by_id = {cand.id: decision for cand, decision in eligible_candidates}

    result = _run_real_inference_safely(
        source_text=source_text,
        candidate_inputs=candidate_inputs,
    )

    threshold = settings.AI_DUPLICATE_THRESHOLD
    top_k = settings.AI_DUPLICATE_TOP_K

    flagged_scores = [
        item
        for item in result.scores
        if result.status == AIAnalysisStatus.COMPLETED and item.similarity_score >= threshold
    ][:top_k]

    matched_pairs_audit = [
        {
            "matched_complaint_id": item.matched_complaint_id,
            "similarity_score": item.similarity_score,
            "date_safety_decision": decision_by_id.get(item.matched_complaint_id),
            "review_status": DuplicateReviewStatus.FLAGGED.value,
        }
        for item in flagged_scores
    ]

    if result.status == AIAnalysisStatus.FAILED:
        predicted_label: Optional[str] = None
    elif flagged_scores:
        predicted_label = "flagged_for_review"
    elif date_conflicts_skipped:
        predicted_label = "date_conflict_suppressed"
    else:
        predicted_label = "no_duplicates_found"

    top_score = flagged_scores[0].similarity_score if flagged_scores else (
        result.scores[0].similarity_score if result.scores else None
    )

    audit_details: dict[str, Any] = {
        **(result.details or {}),
        "threshold": threshold,
        "date_conflict_window_days": conflict_window_days,
        "same_category_only": settings.AI_DUPLICATE_SAME_CATEGORY_ONLY,
        "lookback_days": settings.AI_DUPLICATE_LOOKBACK_DAYS,
        "max_candidates": settings.AI_DUPLICATE_MAX_CANDIDATES,
        "max_distance_km": settings.AI_DUPLICATE_MAX_DISTANCE_KM,
        "candidates_fetched": len(candidates),
        "candidates_evaluated": len(eligible_candidates),
        "date_conflicts_skipped_count": len(date_conflicts_skipped),
        "date_conflicts_skipped": date_conflicts_skipped,
        "flagged_count": len(flagged_scores),
        "matched_pairs": matched_pairs_audit,
    }

    analysis: Optional[AIAnalysis] = None
    try:
        with db.begin_nested():
            for item in flagged_scores:
                existing_pair = db.scalar(
                    select(DuplicateMatch).where(
                        DuplicateMatch.complaint_id == complaint_id,
                        DuplicateMatch.matched_complaint_id == item.matched_complaint_id,
                    )
                )
                if existing_pair is None:
                    db.add(
                        DuplicateMatch(
                            complaint_id=complaint_id,
                            matched_complaint_id=item.matched_complaint_id,
                            similarity_score=item.similarity_score,
                            model_name=result.model_name,
                            is_placeholder=result.is_placeholder,
                            review_status=DuplicateReviewStatus.FLAGGED,
                        )
                    )

            analysis = AIAnalysis(
                complaint_id=complaint_id,
                task_type=AITaskType.DUPLICATE_DETECTION,
                model_name=result.model_name,
                model_version=result.model_version[:50],
                is_placeholder=result.is_placeholder,
                status=result.status,
                predicted_label=predicted_label,
                confidence_score=top_score,
                details=audit_details,
                error_message=result.error_message,
                analyzed_at=datetime.now(timezone.utc),
            )
            db.add(analysis)
            db.flush()

        db.commit()
        logger.info(
            "Duplicate detection finished (complaint_id=%s, status=%s, evaluated=%s, flagged=%s, date_conflicts=%s)",
            complaint_id,
            result.status.value,
            len(eligible_candidates),
            len(flagged_scores),
            len(date_conflicts_skipped),
        )
        return analysis
    except (IntegrityError, SQLAlchemyError):
        logger.exception(
            "Database error while persisting duplicate detection results for complaint_id=%s; "
            "rolling back only post-commit AI transaction.",
            complaint_id,
        )
        if db.in_transaction():
            db.rollback()
        return None


def _authorize_duplicate_viewer(complaint: Complaint, actor: User) -> None:
    """Restrict duplicate match access to Admins or Officers in the complaint's department."""
    if actor.role == UserRole.ADMIN:
        return
    if actor.role == UserRole.OFFICER:
        if actor.department_id is None or complaint.department_id != actor.department_id:
            raise ForbiddenException(
                "You can only access duplicate suggestions for complaints in your assigned department."
            )
        return
    raise ForbiddenException("Only authorized officers or administrators can review duplicates.")


def list_duplicate_matches_for_complaint(
    db: Session,
    complaint_id: int,
    actor: User,
) -> tuple[Complaint, list[DuplicateMatch]]:
    """Return duplicate match suggestions for a complaint after RBAC and dept checks."""
    complaint = db.scalar(select(Complaint).where(Complaint.id == complaint_id))
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    _authorize_duplicate_viewer(complaint, actor)

    matches = list(
        db.scalars(
            select(DuplicateMatch)
            .options(joinedload(DuplicateMatch.matched_complaint))
            .where(DuplicateMatch.complaint_id == complaint.id)
            .order_by(DuplicateMatch.similarity_score.desc(), DuplicateMatch.id.asc())
        ).all()
    )
    return complaint, matches


def review_duplicate_match(
    db: Session,
    complaint_id: int,
    match_id: int,
    review_status: DuplicateReviewStatus,
    reviewer: User,
) -> tuple[Complaint, DuplicateMatch]:
    """Record a human Officer/Admin decision on a flagged duplicate without auto-merging."""
    if review_status not in {
        DuplicateReviewStatus.CONFIRMED_DUPLICATE,
        DuplicateReviewStatus.DISMISSED,
    }:
        raise AppException(
            "Duplicate review status must be either 'confirmed_duplicate' or 'dismissed'."
        )

    complaint = db.scalar(select(Complaint).where(Complaint.id == complaint_id))
    if complaint is None:
        raise NotFoundException("Complaint not found.")

    _authorize_duplicate_viewer(complaint, reviewer)

    match_row = db.scalar(
        select(DuplicateMatch)
        .where(
            DuplicateMatch.id == match_id,
            DuplicateMatch.complaint_id == complaint.id,
        )
        .with_for_update()
    )
    if match_row is None:
        raise NotFoundException("Duplicate match record not found.")

    try:
        match_row.review_status = review_status
        match_row.reviewed_by_id = reviewer.id
        match_row.reviewed_at = datetime.now(timezone.utc)
        db.add(match_row)
        db.commit()
    except Exception:
        db.rollback()
        raise

    refreshed = db.scalar(
        select(DuplicateMatch)
        .options(joinedload(DuplicateMatch.matched_complaint))
        .where(DuplicateMatch.id == match_row.id)
    )
    assert refreshed is not None
    logger.info(
        "DuplicateMatch id=%s reviewed as '%s' by user_id=%s (complaint_id=%s)",
        refreshed.id,
        review_status.value,
        reviewer.id,
        complaint.id,
    )
    return complaint, refreshed


def serialize_duplicate_match(
    source_complaint: Complaint,
    match_row: DuplicateMatch,
) -> DuplicateMatchResponse:
    """Serialize a DuplicateMatch with privacy-safe candidate info and date assessment."""
    matched = match_row.matched_complaint
    assessment = compute_date_assessment(
        source_complaint.incident_date,
        matched.incident_date if matched is not None else None,
    )
    return DuplicateMatchResponse(
        id=match_row.id,
        complaint_id=match_row.complaint_id,
        matched_complaint_id=match_row.matched_complaint_id,
        similarity_score=match_row.similarity_score,
        model_name=match_row.model_name,
        is_placeholder=match_row.is_placeholder,
        review_status=match_row.review_status,
        reviewed_by_id=match_row.reviewed_by_id,
        reviewed_at=match_row.reviewed_at,
        created_at=match_row.created_at,
        matched_complaint=(
            DuplicateCandidateSummary.model_validate(matched)
            if matched is not None
            else None
        ),
        date_assessment=DuplicateDateAssessment(**assessment),
    )


def serialize_duplicate_match_list(
    source_complaint: Complaint,
    matches: list[DuplicateMatch],
) -> DuplicateMatchListResponse:
    """Serialize all duplicate suggestions for a complaint."""
    serialized = [serialize_duplicate_match(source_complaint, row) for row in matches]
    return DuplicateMatchListResponse(
        complaint_id=source_complaint.id,
        incident_date=source_complaint.incident_date,
        total=len(serialized),
        items=serialized,
    )


def list_global_duplicate_queue(
    db: Session,
    review_status: Optional[DuplicateReviewStatus] = None,
    department_id: Optional[int] = None,
    category_id: Optional[int] = None,
    date_uncertain: Optional[bool] = None,
    min_similarity: Optional[float] = None,
    skip: int = 0,
    limit: int = 20,
) -> tuple[list[GlobalDuplicateQueueItem], int]:
    """List paginated duplicate matches across all departments for Admin review."""
    src_alias = aliased(Complaint)
    matched_alias = aliased(Complaint)

    base_stmt = (
        select(DuplicateMatch, src_alias, matched_alias)
        .join(src_alias, DuplicateMatch.complaint_id == src_alias.id)
        .join(matched_alias, DuplicateMatch.matched_complaint_id == matched_alias.id)
    )

    if review_status is not None:
        base_stmt = base_stmt.where(DuplicateMatch.review_status == review_status)
    if department_id is not None:
        base_stmt = base_stmt.where(src_alias.department_id == department_id)
    if category_id is not None:
        base_stmt = base_stmt.where(src_alias.category_id == category_id)
    if min_similarity is not None:
        base_stmt = base_stmt.where(DuplicateMatch.similarity_score >= min_similarity)
    if date_uncertain is True:
        base_stmt = base_stmt.where(
            or_(
                src_alias.incident_date.is_(None),
                matched_alias.incident_date.is_(None),
            )
        )
    elif date_uncertain is False:
        base_stmt = base_stmt.where(
            and_(
                src_alias.incident_date.is_not(None),
                matched_alias.incident_date.is_not(None),
            )
        )

    total = int(
        db.scalar(select(func.count()).select_from(base_stmt.with_only_columns(DuplicateMatch.id).subquery()))
        or 0
    )

    rows = db.execute(
        base_stmt.order_by(
            DuplicateMatch.created_at.desc(),
            DuplicateMatch.similarity_score.desc(),
            DuplicateMatch.id.desc(),
        )
        .offset(skip)
        .limit(limit)
    ).all()

    items: list[GlobalDuplicateQueueItem] = []
    for match_row, src, matched in rows:
        assessment = compute_date_assessment(src.incident_date, matched.incident_date)
        items.append(
            GlobalDuplicateQueueItem(
                id=match_row.id,
                complaint_id=src.id,
                complaint_tracking_id=src.tracking_id,
                complaint_title=src.title,
                complaint_status=src.status,
                complaint_incident_date=src.incident_date,
                department_id=src.department_id,
                category_id=src.category_id,
                matched_complaint_id=matched.id,
                matched_complaint_tracking_id=matched.tracking_id,
                matched_complaint_title=matched.title,
                matched_complaint_status=matched.status,
                matched_complaint_incident_date=matched.incident_date,
                similarity_score=match_row.similarity_score,
                model_name=match_row.model_name,
                is_placeholder=match_row.is_placeholder,
                review_status=match_row.review_status,
                reviewed_by_id=match_row.reviewed_by_id,
                reviewed_at=match_row.reviewed_at,
                created_at=match_row.created_at,
                date_assessment=DuplicateDateAssessment(**assessment),
            )
        )
    return items, total
