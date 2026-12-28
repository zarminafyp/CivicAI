"""Orchestration and savepoint-isolated persistence for AI text category classification."""

import logging
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.ai.placeholders.text_classifier import classify_complaint_text_placeholder
from app.ai.providers.xlmr_text_classifier import (
    DEFAULT_MODEL_VERSION,
    REAL_MODEL_NAME,
    classify_complaint_text_xlmr,
)
from app.ai.schemas import AIProviderUnavailableError, TextClassificationResult
from app.core.config import settings
from app.models.ai_analysis import AIAnalysis
from app.models.category import Category
from app.models.complaint import Complaint
from app.models.enums import AIAnalysisStatus, AITaskType

logger = logging.getLogger(__name__)


def _sanitize_inference_error(exc: Exception) -> str:
    """Return a concise public-safe error summary without paths or tracebacks."""
    if isinstance(exc, AIProviderUnavailableError):
        return "AI text classifier model is currently unavailable."
    return "AI text classification failed during inference."


def _run_inference_safely(title: str, description: str, mode: str) -> TextClassificationResult:
    """Execute placeholder or real model inference in memory without touching DB transactions."""
    if mode == "placeholder":
        return classify_complaint_text_placeholder(title=title, description=description)

    try:
        return classify_complaint_text_xlmr(
            title=title,
            description=description,
            model_path=settings.AI_TEXT_MODEL_PATH,
            max_length=settings.AI_TEXT_MAX_LENGTH,
        )
    except Exception as exc:
        logger.warning("XLM-RoBERTa text classification failed: %s", exc)
        return TextClassificationResult(
            status=AIAnalysisStatus.FAILED,
            is_placeholder=False,
            model_name=REAL_MODEL_NAME,
            model_version=DEFAULT_MODEL_VERSION,
            predicted_label=None,
            confidence_score=None,
            details={
                "mode": "real",
                "is_trained_model": True,
                "threshold_calibrated": False,
                "max_length": settings.AI_TEXT_MAX_LENGTH,
            },
            error_message=_sanitize_inference_error(exc),
        )


def analyze_and_record_complaint(
    db: Session,
    complaint: Complaint,
) -> Optional[AIAnalysis]:
    """Run text classification post-commit and persist AIAnalysis safely using a savepoint."""
    mode = settings.AI_TEXT_MODE
    if mode == "off":
        logger.debug(
            "Skipping AI text classification because AI_TEXT_MODE='off' (complaint_id=%s)",
            complaint.id,
        )
        return None

    complaint_id = complaint.id
    result = _run_inference_safely(
        title=complaint.title,
        description=complaint.description,
        mode=mode,
    )

    threshold = settings.AI_TEXT_CONFIDENCE_THRESHOLD
    above_threshold = (
        not result.is_placeholder
        and result.status == AIAnalysisStatus.COMPLETED
        and result.confidence_score is not None
        and result.confidence_score >= threshold
    )

    details = {
        **(result.details or {}),
        "confidence_threshold": threshold,
        "above_threshold": above_threshold,
        "threshold_calibrated": False,
    }

    analysis: Optional[AIAnalysis] = None
    try:
        with db.begin_nested():
            suggested_category_id: Optional[int] = None
            if above_threshold and result.predicted_label:
                suggested_category = db.scalar(
                    select(Category).where(
                        Category.name == result.predicted_label,
                        Category.is_active.is_(True),
                    )
                )
                if suggested_category is not None:
                    suggested_category_id = suggested_category.id
                    complaint.ai_suggested_category_id = suggested_category_id
                else:
                    details["unmapped_predicted_label"] = result.predicted_label

            details["suggested_category_id"] = suggested_category_id

            analysis = AIAnalysis(
                complaint_id=complaint_id,
                task_type=AITaskType.TEXT_CLASSIFICATION,
                model_name=result.model_name,
                model_version=result.model_version,
                is_placeholder=result.is_placeholder,
                status=result.status,
                predicted_label=result.predicted_label,
                confidence_score=result.confidence_score,
                details=details,
                error_message=result.error_message,
                analyzed_at=datetime.now(timezone.utc),
            )
            db.add(analysis)
            db.flush()

        db.commit()
        return analysis
    except SQLAlchemyError:
        logger.exception(
            "Database error while persisting AI text analysis for complaint_id=%s; "
            "rolling back only post-commit AI transaction.",
            complaint_id,
        )
        if db.in_transaction():
            db.rollback()
        return None


def preview_complaint_classification(
    db: Session,
    title: str,
    description: str,
) -> dict[str, Any]:
    """Run read-only pre-submission XLM-R text classification without writing any DB records."""
    mode = settings.AI_TEXT_MODE
    threshold = settings.AI_TEXT_CONFIDENCE_THRESHOLD

    if mode == "off":
        return {
            "available": False,
            "mode": mode,
            "is_placeholder": False,
            "status": AIAnalysisStatus.SKIPPED,
            "predicted_category": None,
            "predicted_category_id": None,
            "confidence_score": None,
            "above_threshold": False,
            "confidence_threshold": threshold,
            "top_predictions": [],
            "model_name": None,
            "model_version": None,
            "inference_ms": None,
            "message": "AI category suggestion is currently disabled.",
        }

    result = _run_inference_safely(title=title, description=description, mode=mode)

    if result.is_placeholder:
        return {
            "available": False,
            "mode": mode,
            "is_placeholder": True,
            "status": result.status,
            "predicted_category": None,
            "predicted_category_id": None,
            "confidence_score": None,
            "above_threshold": False,
            "confidence_threshold": threshold,
            "top_predictions": [],
            "model_name": result.model_name,
            "model_version": result.model_version,
            "inference_ms": None,
            "message": "AI category suggestion is unavailable in placeholder mode.",
        }

    if result.status != AIAnalysisStatus.COMPLETED or not result.predicted_label:
        return {
            "available": False,
            "mode": mode,
            "is_placeholder": False,
            "status": AIAnalysisStatus.FAILED,
            "predicted_category": None,
            "predicted_category_id": None,
            "confidence_score": None,
            "above_threshold": False,
            "confidence_threshold": threshold,
            "top_predictions": [],
            "model_name": result.model_name,
            "model_version": result.model_version,
            "inference_ms": None,
            "message": result.error_message or "AI category suggestion is temporarily unavailable.",
        }

    active_categories = db.scalars(
        select(Category).where(Category.is_active.is_(True))
    ).all()
    categories_by_name = {cat.name: cat for cat in active_categories}

    matched_category = categories_by_name.get(result.predicted_label)
    details = result.details or {}
    raw_top = details.get("top_probabilities") or []
    top_predictions = [
        {
            "label": str(item["label"]),
            "probability": float(item["probability"]),
            "category_id": (
                categories_by_name[item["label"]].id
                if item.get("label") in categories_by_name
                else None
            ),
        }
        for item in raw_top
        if isinstance(item, dict) and "label" in item and "probability" in item
    ]

    above_threshold = (
        result.confidence_score is not None and result.confidence_score >= threshold
    )

    if matched_category is None:
        return {
            "available": False,
            "mode": mode,
            "is_placeholder": False,
            "status": AIAnalysisStatus.COMPLETED,
            "predicted_category": result.predicted_label,
            "predicted_category_id": None,
            "confidence_score": result.confidence_score,
            "above_threshold": above_threshold,
            "confidence_threshold": threshold,
            "top_predictions": top_predictions,
            "model_name": result.model_name,
            "model_version": result.model_version,
            "inference_ms": details.get("inference_ms"),
            "message": "Predicted category is not mapped to an active category.",
        }

    return {
        "available": True,
        "mode": mode,
        "is_placeholder": False,
        "status": AIAnalysisStatus.COMPLETED,
        "predicted_category": matched_category.name,
        "predicted_category_id": matched_category.id,
        "confidence_score": result.confidence_score,
        "above_threshold": above_threshold,
        "confidence_threshold": threshold,
        "top_predictions": top_predictions,
        "model_name": result.model_name,
        "model_version": result.model_version,
        "inference_ms": details.get("inference_ms"),
        "message": None,
    }
