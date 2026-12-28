"""Read-only, lazy-loaded Sentence Transformer v2.1 duplicate detection provider."""

import json
import logging
import re
import threading
import time
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

import numpy as np

from app.ai.schemas import (
    AIProviderUnavailableError,
    DuplicateCandidateScore,
    DuplicateDetectionResult,
)
from app.models.enums import AIAnalysisStatus

logger = logging.getLogger(__name__)

REAL_DUPLICATE_MODEL_NAME = "civic-dup-e5-qp_swapped-cosentloss-v2.1"
DEFAULT_DUPLICATE_MODEL_VERSION = "civic-dup-e5-qp_swapped-cosentloss-v2.1"
DEFAULT_MAX_SEQ_LENGTH = 192


def normalize_whitespace(text: str) -> str:
    """Normalize internal whitespace to match v2.1 training and inference preprocessing."""
    return re.sub(r"\s+", " ", (text or "").strip())


def format_complaint_text(title: str, description: str) -> str:
    """Combine complaint title and description into one clean text string."""
    clean_title = normalize_whitespace(title)
    clean_description = normalize_whitespace(description)
    if not clean_title:
        return clean_description
    if not clean_description:
        return clean_title
    separator = " " if clean_title[-1] in ".!?" else ". "
    return f"{clean_title}{separator}{clean_description}"


def format_for_e5_model(text: str, role: str, prefix_strategy: str) -> str:
    """Apply the E5 prefix convention matching results_v2_1/inference.py."""
    clean = normalize_whitespace(text)
    if prefix_strategy == "e5_symmetric_query":
        return f"query: {clean}"
    if prefix_strategy == "e5_query_passage":
        return f"{'query' if role == 'left' else 'passage'}: {clean}"
    return clean


@dataclass(frozen=True)
class _LoadedDuplicateArtifacts:
    """Cached read-only tokenizer, encoder model, and validated v2.1 config."""

    artifact_dir: Path
    model_dir: Path
    model_version: str
    prefix_strategy: str
    symmetric_scoring: bool
    max_seq_length: int
    config_threshold: float
    tokenizer: Any
    model: Any
    torch_module: Any
    torch_f: Any
    device: str
    load_ms: float


_CACHE_LOCK = threading.Lock()
_CACHED_ARTIFACTS: dict[str, _LoadedDuplicateArtifacts] = {}


def clear_duplicate_cache() -> None:
    """Clear cached duplicate detector artifacts (primarily for isolated tests)."""
    with _CACHE_LOCK:
        _CACHED_ARTIFACTS.clear()


def _load_artifacts(artifact_dir: str) -> _LoadedDuplicateArtifacts:
    """Lazy-import ML libraries and load the local v2.1 model directory read-only."""
    if not artifact_dir or not artifact_dir.strip():
        raise AIProviderUnavailableError(
            "AI_DUPLICATE_MODEL_PATH must be configured when AI_DUPLICATE_MODE='real'."
        )

    base_path = Path(artifact_dir.strip()).resolve()
    cache_key = str(base_path)

    with _CACHE_LOCK:
        cached = _CACHED_ARTIFACTS.get(cache_key)
        if cached is not None:
            return cached

        if not base_path.is_dir():
            raise AIProviderUnavailableError(
                f"Configured AI_DUPLICATE_MODEL_PATH does not exist or is not a directory: {base_path}"
            )

        cfg_path = base_path / "model_config.json"
        model_dir = base_path / "final_model"
        if not cfg_path.is_file():
            raise AIProviderUnavailableError(
                f"Duplicate detector directory is missing model_config.json: {base_path}"
            )
        if not model_dir.is_dir():
            raise AIProviderUnavailableError(
                f"Duplicate detector directory is missing final_model/: {base_path}"
            )

        required_files = (
            "config.json",
            "model.safetensors",
            "tokenizer.json",
            "tokenizer_config.json",
        )
        missing = [name for name in required_files if not (model_dir / name).is_file()]
        if missing:
            raise AIProviderUnavailableError(
                f"Duplicate model checkpoint is missing required files: {', '.join(missing)}"
            )

        pooling_cfg_path = model_dir / "1_Pooling" / "config.json"
        if pooling_cfg_path.is_file():
            pooling_cfg = json.loads(pooling_cfg_path.read_text(encoding="utf-8"))
            if not pooling_cfg.get("pooling_mode_mean_tokens", True):
                raise AIProviderUnavailableError(
                    "Unsupported pooling mode in checkpoint; expected pooling_mode_mean_tokens=true."
                )

        try:
            import torch
            import torch.nn.functional as F
            from transformers import AutoModel, AutoTokenizer
        except ImportError as exc:
            raise AIProviderUnavailableError(
                "ML dependencies ('torch' and 'transformers') are not installed for AI_DUPLICATE_MODE='real'."
            ) from exc

        load_start_ns = time.perf_counter_ns()
        try:
            model_cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
            model_version = str(model_cfg.get("model_version") or DEFAULT_DUPLICATE_MODEL_VERSION)
            prefix_strategy = str(model_cfg.get("prefix_strategy") or "e5_query_passage")
            symmetric_scoring = bool(model_cfg.get("symmetric_scoring", True))
            max_seq_length = int(model_cfg.get("max_seq_length", DEFAULT_MAX_SEQ_LENGTH))
            config_threshold = float(model_cfg.get("primary_threshold", 0.51))

            tokenizer = AutoTokenizer.from_pretrained(str(model_dir), local_files_only=True)
            model = AutoModel.from_pretrained(str(model_dir), local_files_only=True)
            device = "cuda" if torch.cuda.is_available() else "cpu"
            model.to(device)
            model.eval()
        except AIProviderUnavailableError:
            raise
        except Exception as exc:
            raise AIProviderUnavailableError(
                f"Failed to load duplicate detection v2.1 checkpoint from {base_path}: {exc}"
            ) from exc

        load_ms = round((time.perf_counter_ns() - load_start_ns) / 1_000_000, 3)
        loaded = _LoadedDuplicateArtifacts(
            artifact_dir=base_path,
            model_dir=model_dir,
            model_version=model_version,
            prefix_strategy=prefix_strategy,
            symmetric_scoring=symmetric_scoring,
            max_seq_length=max_seq_length,
            config_threshold=config_threshold,
            tokenizer=tokenizer,
            model=model,
            torch_module=torch,
            torch_f=F,
            device=device,
            load_ms=load_ms,
        )
        _CACHED_ARTIFACTS[cache_key] = loaded
        logger.info(
            "Loaded read-only duplicate v2.1 checkpoint (version=%s, device=%s, load_ms=%.2f)",
            model_version,
            device,
            load_ms,
        )
        return loaded


def _encode_formatted(
    artifacts: _LoadedDuplicateArtifacts,
    formatted_texts: Sequence[str],
    max_seq_length: Optional[int] = None,
    batch_size: int = 32,
) -> np.ndarray:
    """Encode prefixed texts using attention-mask mean pooling and L2 normalization."""
    if not formatted_texts:
        return np.zeros((0, 768), dtype=np.float32)

    effective_max_len = max_seq_length or artifacts.max_seq_length
    vecs: list[np.ndarray] = []

    with artifacts.torch_module.inference_mode():
        for start in range(0, len(formatted_texts), batch_size):
            batch = list(formatted_texts[start : start + batch_size])
            encoded = artifacts.tokenizer(
                batch,
                padding=True,
                truncation=True,
                max_length=effective_max_len,
                return_tensors="pt",
            ).to(artifacts.device)
            hidden = artifacts.model(**encoded).last_hidden_state
            mask = encoded["attention_mask"].unsqueeze(-1).expand(hidden.size()).float()
            pooled = artifacts.torch_module.sum(hidden * mask, dim=1) / artifacts.torch_module.clamp(
                mask.sum(dim=1), min=1e-9
            )
            normalized = artifacts.torch_f.normalize(pooled, p=2, dim=1).cpu().numpy()
            vecs.append(normalized)

    embeddings = np.vstack(vecs).astype(np.float32)
    return embeddings / np.clip(np.linalg.norm(embeddings, axis=1, keepdims=True), 1e-12, None)


def score_complaint_pair_v21(
    complaint1_text: str,
    complaint2_text: str,
    model_path: str,
    max_length: Optional[int] = None,
) -> float:
    """Score one complaint pair identically to results_v2_1/inference.py (for parity & testing)."""
    artifacts = _load_artifacts(model_path)
    strategy = artifacts.prefix_strategy

    if strategy == "e5_symmetric_query":
        t1 = format_for_e5_model(complaint1_text, "left", strategy)
        t2 = format_for_e5_model(complaint2_text, "right", strategy)
        vecs = _encode_formatted(artifacts, [t1, t2], max_seq_length=max_length)
        return round(float(np.sum(vecs[0] * vecs[1])), 6)

    if artifacts.symmetric_scoring:
        q1 = format_for_e5_model(complaint1_text, "left", strategy)
        p2 = format_for_e5_model(complaint2_text, "right", strategy)
        q2 = format_for_e5_model(complaint2_text, "left", strategy)
        p1 = format_for_e5_model(complaint1_text, "right", strategy)
        vecs = _encode_formatted(artifacts, [q1, p2, q2, p1], max_seq_length=max_length)
        cos = 0.5 * (float(np.sum(vecs[0] * vecs[1])) + float(np.sum(vecs[2] * vecs[3])))
        return round(cos, 6)

    t1 = format_for_e5_model(complaint1_text, "left", strategy)
    t2 = format_for_e5_model(complaint2_text, "right", strategy)
    vecs = _encode_formatted(artifacts, [t1, t2], max_seq_length=max_length)
    return round(float(np.sum(vecs[0] * vecs[1])), 6)


def detect_duplicates_v21(
    source_text: str,
    candidates: Sequence[tuple[int, str]],
    model_path: str,
    max_length: Optional[int] = None,
    batch_size: int = 32,
) -> DuplicateDetectionResult:
    """Compute symmetric v2.1 cosine similarities between a complaint and bounded candidates."""
    artifacts = _load_artifacts(model_path)
    strategy = artifacts.prefix_strategy
    effective_max_len = max_length or artifacts.max_seq_length

    start_ns = time.perf_counter_ns()
    if not candidates:
        return DuplicateDetectionResult(
            status=AIAnalysisStatus.COMPLETED,
            is_placeholder=False,
            model_name=REAL_DUPLICATE_MODEL_NAME,
            model_version=artifacts.model_version,
            scores=[],
            details={
                "mode": "real",
                "is_trained_model": True,
                "prefix_strategy": strategy,
                "symmetric_scoring": artifacts.symmetric_scoring,
                "max_seq_length": effective_max_len,
                "device": artifacts.device,
                "load_ms": artifacts.load_ms,
                "inference_ms": 0.0,
                "candidates_evaluated": 0,
            },
            error_message=None,
        )

    candidate_ids = [cid for cid, _ in candidates]
    candidate_texts = [text for _, text in candidates]

    if strategy == "e5_symmetric_query" or not artifacts.symmetric_scoring:
        src_formatted = format_for_e5_model(source_text, "left", strategy)
        cand_formatted = [
            format_for_e5_model(ctext, "right", strategy) for ctext in candidate_texts
        ]
        vecs = _encode_formatted(
            artifacts,
            [src_formatted, *cand_formatted],
            max_seq_length=effective_max_len,
            batch_size=batch_size,
        )
        src_vec = vecs[0]
        cand_vecs = vecs[1:]
        raw_scores = cand_vecs @ src_vec
    else:
        # e5_query_passage with symmetric A<->B averaging:
        # 0.5 * (cos(query(src), passage(cand)) + cos(query(cand), passage(src)))
        q_src = format_for_e5_model(source_text, "left", strategy)
        p_src = format_for_e5_model(source_text, "right", strategy)
        p_cands = [format_for_e5_model(t, "right", strategy) for t in candidate_texts]
        q_cands = [format_for_e5_model(t, "left", strategy) for t in candidate_texts]

        n = len(candidate_texts)
        all_vecs = _encode_formatted(
            artifacts,
            [q_src, p_src, *p_cands, *q_cands],
            max_seq_length=effective_max_len,
            batch_size=batch_size,
        )
        q_src_vec = all_vecs[0]
        p_src_vec = all_vecs[1]
        p_cand_vecs = all_vecs[2 : 2 + n]
        q_cand_vecs = all_vecs[2 + n : 2 + 2 * n]

        cos_forward = p_cand_vecs @ q_src_vec
        cos_reverse = q_cand_vecs @ p_src_vec
        raw_scores = 0.5 * (cos_forward + cos_reverse)

    scores = [
        DuplicateCandidateScore(
            matched_complaint_id=cid,
            similarity_score=round(float(score), 6),
        )
        for cid, score in zip(candidate_ids, raw_scores)
    ]
    scores.sort(key=lambda item: item.similarity_score, reverse=True)
    elapsed_ms = round((time.perf_counter_ns() - start_ns) / 1_000_000, 3)

    return DuplicateDetectionResult(
        status=AIAnalysisStatus.COMPLETED,
        is_placeholder=False,
        model_name=REAL_DUPLICATE_MODEL_NAME,
        model_version=artifacts.model_version,
        scores=scores,
        details={
            "mode": "real",
            "is_trained_model": True,
            "prefix_strategy": strategy,
            "symmetric_scoring": artifacts.symmetric_scoring,
            "max_seq_length": effective_max_len,
            "device": artifacts.device,
            "load_ms": artifacts.load_ms,
            "inference_ms": elapsed_ms,
            "candidates_evaluated": len(candidates),
        },
        error_message=None,
    )
