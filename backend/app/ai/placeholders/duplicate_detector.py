"""Explicit placeholder duplicate detector used when AI_DUPLICATE_MODE is 'placeholder'."""

from collections.abc import Sequence

from app.ai.schemas import DuplicateDetectionResult
from app.models.enums import AIAnalysisStatus

PLACEHOLDER_DUPLICATE_MODEL_NAME = "placeholder-duplicate-detector"
PLACEHOLDER_DUPLICATE_MODEL_VERSION = "0.1.0"


def detect_duplicates_placeholder(
    source_text: str,
    candidates: Sequence[tuple[int, str]],
) -> DuplicateDetectionResult:
    """Return an explicit placeholder result without fabricating duplicate scores or matches."""
    return DuplicateDetectionResult(
        status=AIAnalysisStatus.COMPLETED,
        is_placeholder=True,
        model_name=PLACEHOLDER_DUPLICATE_MODEL_NAME,
        model_version=PLACEHOLDER_DUPLICATE_MODEL_VERSION,
        scores=[],
        details={
            "mode": "placeholder",
            "is_trained_model": False,
            "candidates_evaluated": len(candidates),
            "source_char_length": len(source_text.strip()),
            "notice": "Placeholder duplicate detector output; not a trained Sentence Transformer v2.1 prediction.",
        },
        error_message=None,
    )
