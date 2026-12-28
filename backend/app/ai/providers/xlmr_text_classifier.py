"""Read-only, lazy-loaded XLM-RoBERTa text category classifier provider."""

import json
import logging
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.ai.schemas import AIProviderUnavailableError, TextClassificationResult
from app.models.enums import AIAnalysisStatus

logger = logging.getLogger(__name__)

REAL_MODEL_NAME = "xlm-roberta-base-scms"
DEFAULT_MODEL_VERSION = "exp03_lr3e5_wd001_s42_s1024"
EXPECTED_CATEGORIES: frozenset[str] = frozenset(
    {
        "Roads",
        "Garbage",
        "Water",
        "Sewerage",
        "Streetlights",
        "Electricity",
        "Public Safety",
        "Other",
    }
)


def format_complaint_text(title: str, description: str) -> str:
    """Format complaint title and description into one text string matching training."""
    clean_title = title.strip()
    clean_description = description.strip()
    if not clean_title:
        return clean_description
    if not clean_description:
        return clean_title
    separator = " " if clean_title[-1] in ".!?" else ". "
    return f"{clean_title}{separator}{clean_description}"


@dataclass(frozen=True)
class _LoadedXLMRArtifacts:
    """Cached read-only XLM-RoBERTa tokenizer, model, and validated label map."""

    checkpoint_path: Path
    model_version: str
    tokenizer: Any
    model: Any
    torch_module: Any
    id2label: dict[int, str]
    device: str
    load_ms: float


_CACHE_LOCK = threading.Lock()
_CACHED_ARTIFACTS: dict[str, _LoadedXLMRArtifacts] = {}


def clear_xlmr_cache() -> None:
    """Clear cached model/tokenizer artifacts (primarily for isolated tests)."""
    with _CACHE_LOCK:
        _CACHED_ARTIFACTS.clear()


def _normalize_id2label(raw_id2label: object) -> dict[int, str]:
    """Validate and normalize checkpoint id2label keys to ints across the 8 expected categories."""
    if not isinstance(raw_id2label, dict) or not raw_id2label:
        raise AIProviderUnavailableError("Checkpoint config.json has an invalid or empty id2label mapping.")

    normalized: dict[int, str] = {}
    for key, val in raw_id2label.items():
        try:
            idx = int(key)
        except (TypeError, ValueError) as exc:
            raise AIProviderUnavailableError(
                f"Checkpoint id2label contains non-integer key {key!r}."
            ) from exc
        if not isinstance(val, str) or not val.strip():
            raise AIProviderUnavailableError(
                f"Checkpoint id2label contains invalid label {val!r} for index {idx}."
            )
        normalized[idx] = val.strip()

    if set(normalized.values()) != EXPECTED_CATEGORIES:
        raise AIProviderUnavailableError(
            "Checkpoint id2label categories do not match the 8 backend categories."
        )
    return normalized


def _load_artifacts(checkpoint_dir: str) -> _LoadedXLMRArtifacts:
    """Lazy-import ML libraries and load the local XLM-RoBERTa checkpoint read-only."""
    if not checkpoint_dir or not checkpoint_dir.strip():
        raise AIProviderUnavailableError(
            "AI_TEXT_MODEL_PATH must be configured when AI_TEXT_MODE='real'."
        )

    checkpoint_path = Path(checkpoint_dir.strip()).resolve()
    cache_key = str(checkpoint_path)

    with _CACHE_LOCK:
        cached = _CACHED_ARTIFACTS.get(cache_key)
        if cached is not None:
            return cached

        if not checkpoint_path.is_dir():
            raise AIProviderUnavailableError(
                f"Configured AI_TEXT_MODEL_PATH does not exist or is not a directory: {checkpoint_path}"
            )

        required_files = ("config.json", "model.safetensors", "tokenizer.json", "tokenizer_config.json")
        missing = [name for name in required_files if not (checkpoint_path / name).is_file()]
        if missing:
            raise AIProviderUnavailableError(
                f"XLM-RoBERTa checkpoint directory is missing required files: {', '.join(missing)}"
            )

        try:
            import torch
            from transformers import (
                AutoConfig,
                AutoModelForSequenceClassification,
                AutoTokenizer,
            )
        except ImportError as exc:
            raise AIProviderUnavailableError(
                "ML dependencies ('torch' and 'transformers') are not installed for AI_TEXT_MODE='real'."
            ) from exc

        load_start_ns = time.perf_counter_ns()
        try:
            config = AutoConfig.from_pretrained(str(checkpoint_path), local_files_only=True)
            architectures = getattr(config, "architectures", None) or []
            if (
                "XLMRobertaForSequenceClassification" not in architectures
                and getattr(config, "model_type", None) != "xlm-roberta"
            ):
                raise AIProviderUnavailableError(
                    f"Unsupported model architecture in checkpoint: {architectures!r}"
                )

            id2label = _normalize_id2label(getattr(config, "id2label", None))

            model_version = DEFAULT_MODEL_VERSION
            meta_file = checkpoint_path / "selected_meta.json"
            if meta_file.is_file():
                meta = json.loads(meta_file.read_text(encoding="utf-8"))
                if isinstance(meta, dict) and isinstance(meta.get("run_id"), str) and meta["run_id"].strip():
                    model_version = meta["run_id"].strip()

            tokenizer = AutoTokenizer.from_pretrained(str(checkpoint_path), local_files_only=True)
            model = AutoModelForSequenceClassification.from_pretrained(
                str(checkpoint_path),
                local_files_only=True,
            )
            device = "cuda" if torch.cuda.is_available() else "cpu"
            model.to(device)
            model.eval()
        except AIProviderUnavailableError:
            raise
        except Exception as exc:
            raise AIProviderUnavailableError(
                f"Failed to load XLM-RoBERTa checkpoint from {checkpoint_path}: {exc}"
            ) from exc

        load_ms = round((time.perf_counter_ns() - load_start_ns) / 1_000_000, 3)
        loaded = _LoadedXLMRArtifacts(
            checkpoint_path=checkpoint_path,
            model_version=model_version,
            tokenizer=tokenizer,
            model=model,
            torch_module=torch,
            id2label=id2label,
            device=device,
            load_ms=load_ms,
        )
        _CACHED_ARTIFACTS[cache_key] = loaded
        logger.info(
            "Loaded read-only XLM-RoBERTa checkpoint (version=%s, device=%s, load_ms=%.2f)",
            model_version,
            device,
            load_ms,
        )
        return loaded


def classify_complaint_text_xlmr(
    title: str,
    description: str,
    model_path: str,
    max_length: int = 128,
) -> TextClassificationResult:
    """Run read-only XLM-RoBERTa category inference on complaint title + description."""
    artifacts = _load_artifacts(model_path)
    formatted_text = format_complaint_text(title, description)

    start_ns = time.perf_counter_ns()
    encoded = artifacts.tokenizer(
        formatted_text,
        truncation=True,
        max_length=max_length,
        return_tensors="pt",
    )
    token_count = int(encoded["input_ids"].shape[1])
    model_inputs = {k: v.to(artifacts.device) for k, v in encoded.items()}

    with artifacts.torch_module.inference_mode():
        outputs = artifacts.model(**model_inputs)
        probs = artifacts.torch_module.softmax(outputs.logits[0], dim=-1)

    pred_idx = int(artifacts.torch_module.argmax(probs).item())
    confidence = float(probs[pred_idx].item())
    predicted_label = artifacts.id2label[pred_idx]
    elapsed_ms = round((time.perf_counter_ns() - start_ns) / 1_000_000, 3)

    all_probs = {
        artifacts.id2label[idx]: round(float(probs[idx].item()), 6)
        for idx in sorted(artifacts.id2label)
    }
    top_probs = [
        {"label": label, "probability": prob}
        for label, prob in sorted(all_probs.items(), key=lambda item: item[1], reverse=True)[:3]
    ]

    return TextClassificationResult(
        status=AIAnalysisStatus.COMPLETED,
        is_placeholder=False,
        model_name=REAL_MODEL_NAME,
        model_version=artifacts.model_version,
        predicted_label=predicted_label,
        confidence_score=round(confidence, 6),
        details={
            "mode": "real",
            "is_trained_model": True,
            "threshold_calibrated": False,
            "max_length": max_length,
            "token_count": token_count,
            "device": artifacts.device,
            "load_ms": artifacts.load_ms,
            "inference_ms": elapsed_ms,
            "top_probabilities": top_probs,
            "all_probabilities": all_probs,
        },
        error_message=None,
    )
