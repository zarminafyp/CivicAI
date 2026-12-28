"""Internal typed contracts for AI inference modules."""

from dataclasses import dataclass, field
from typing import Any, Optional

from app.models.enums import AIAnalysisStatus


class AIProviderUnavailableError(RuntimeError):
    """Raised when an AI provider cannot load required ML libraries or model files."""


@dataclass(frozen=True)
class TextClassificationResult:
    """Structured output returned by placeholder or real text category classifiers."""

    status: AIAnalysisStatus
    is_placeholder: bool
    model_name: str
    model_version: str
    predicted_label: Optional[str] = None
    confidence_score: Optional[float] = None
    details: dict[str, Any] = field(default_factory=dict)
    error_message: Optional[str] = None


@dataclass(frozen=True)
class DuplicateCandidateScore:
    """Pairwise cosine similarity score between source complaint and a candidate."""

    matched_complaint_id: int
    similarity_score: float


@dataclass(frozen=True)
class DuplicateDetectionResult:
    """Structured output returned by placeholder or real duplicate detection providers."""

    status: AIAnalysisStatus
    is_placeholder: bool
    model_name: str
    model_version: str
    scores: list[DuplicateCandidateScore] = field(default_factory=list)
    details: dict[str, Any] = field(default_factory=dict)
    error_message: Optional[str] = None
