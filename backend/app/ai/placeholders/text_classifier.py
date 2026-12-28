"""Explicit placeholder text classifier used when AI_TEXT_MODE is 'placeholder'."""

from app.ai.schemas import TextClassificationResult
from app.models.enums import AIAnalysisStatus

PLACEHOLDER_MODEL_NAME = "placeholder-text-classifier"
PLACEHOLDER_MODEL_VERSION = "0.1.0"


def classify_complaint_text_placeholder(title: str, description: str) -> TextClassificationResult:
    """Return an explicit placeholder result without claiming a model prediction."""
    return TextClassificationResult(
        status=AIAnalysisStatus.COMPLETED,
        is_placeholder=True,
        model_name=PLACEHOLDER_MODEL_NAME,
        model_version=PLACEHOLDER_MODEL_VERSION,
        predicted_label=None,
        confidence_score=None,
        details={
            "mode": "placeholder",
            "is_trained_model": False,
            "threshold_calibrated": False,
            "input_char_length": len(title.strip()) + len(description.strip()),
            "notice": "Placeholder classifier output; not a trained XLM-RoBERTa prediction.",
        },
        error_message=None,
    )
