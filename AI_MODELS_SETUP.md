# CivicAI AI Models & Algorithms Setup Guide

CivicAI runs **three real AI/ML analytics modules** alongside **two placeholder extension hooks**. Because trained Transformer weights exceed GitHub's **100 MB per-file limit**, model checkpoints are **excluded from Git** and distributed separately.

---

## 1. AI Module Status Overview

| Module | Algorithm / Backbone | Runtime Status | Weight Download Needed? | Config Flag |
|---|---|---|---|---|
| **Multilingual Text Classification** | Fine-tuned `FacebookAI/xlm-roberta-base` (`xlm-roberta-base-scms`) | **Integrated (Real)** | **Yes (~1.05 GB)** | `AI_TEXT_MODE="real"` |
| **Semantic Duplicate Detection** | Fine-tuned `intfloat/multilingual-e5-base` (`CoSENTLoss`, v2.1) | **Integrated (Real)** | **Yes (~1.06 GB)** | `AI_DUPLICATE_MODE="real"` |
| **Geographic Hotspot Clustering** | `scikit-learn` `DBSCAN` (Haversine metric) | **Integrated (Real)** | **No** (`requirements-ai.txt`) | `HOTSPOT_DBSCAN_*` |
| Priority Prediction (XGBoost) | — | **Not Integrated (Placeholder)** | No | `AI_PRIORITY_MODE="placeholder"` |
| Image Hazard Analysis (YOLO) | — | **Not Integrated (Placeholder)** | No | `AI_IMAGE_MODE="placeholder"` |

> **Zero-Checkpoint Fallback Mode:**  
> If you want to test the full UI, authentication, complaint workflow, and PostgreSQL integration **before** downloading ~2.1 GB of model weights, leave `AI_TEXT_MODE="placeholder"` and `AI_DUPLICATE_MODE="placeholder"` in `backend/.env`. Notice that DBSCAN clustering still requires `scikit-learn` from `backend/requirements-ai.txt`.

---

## 2. Model File Sizes & GitHub Limits

### Model 1 — XLM-RoBERTa Classifier (`final_selected_checkpoint/`)

Verified files required by `backend/app/ai/providers/xlmr_text_classifier.py`:

| File | Size | Required for Inference? | Notes |
|---|---|---|---|
| `model.safetensors` | `1,060.70 MB` | **Required** | Fine-tuned transformer weights (exceeds GitHub 100 MB limit) |
| `tokenizer.json` | `16.31 MB` | **Required** | SentencePiece / XLM-R fast tokenizer |
| `config.json` | `1,174 bytes` | **Required** | Contains validated 8-category `id2label` mapping |
| `tokenizer_config.json` | `343 bytes` | **Required** | Tokenizer config |
| `selected_meta.json` | `72 bytes` | Optional (read if present) | Records `run_id` (`exp03_lr3e5_wd001_s42_s1024`) |
| *Excluded training artifacts* | `checkpoints/`, logs, CSVs | **Not needed** | Excluded from sharing |

### Model 2 — E5 v2.1 Duplicate Detector (`results_v2_1/`)

Verified files required by `backend/app/ai/providers/st_duplicate_detector.py`:

| Relative Path | Size | Required for Inference? | Notes |
|---|---|---|---|
| `model_config.json` | `667 bytes` | **Required** | Prefix strategy (`e5_query_passage`), symmetric flag, thresholds |
| `final_model/model.safetensors` | `1,060.67 MB` | **Required** | Fine-tuned encoder weights (exceeds GitHub 100 MB limit) |
| `final_model/tokenizer.json` | `16.29 MB` | **Required** | Fast tokenizer |
| `final_model/sentencepiece.bpe.model` | `4.83 MB` | **Required** | BPE vocabulary |
| `final_model/config.json` | `656 bytes` | **Required** | Model architecture config |
| `final_model/tokenizer_config.json` | `1,177 bytes` | **Required** | Tokenizer settings |
| `final_model/1_Pooling/config.json` | `296 bytes` | **Required** | Verified `pooling_mode_mean_tokens=true` |
| `final_model/config_sentence_transformers.json`, `modules.json`, `sentence_bert_config.json`, `special_tokens_map.json` | `< 2 KB` | Recommended | Standard SentenceTransformers metadata |
| *Excluded training/research files* | `experiments/`, `data/`, `.venv/`, `*.zip`, CSVs | **Not needed** | Do NOT share private datasets or training caches |

### Why Git LFS Is Not Recommended Here
GitHub imposes a hard **100 MB per-file block** on standard Git pushes (`1,060.70 MB` and `1,060.67 MB` will be rejected immediately). Even **Git LFS** on a free personal GitHub account typically includes only **1–2 GB** total storage/monthly bandwidth, which a **~2.15 GB** checkpoint pair would saturate on the first clone. Host the two zipped inference directories externally instead.

---

## 3. Recommended Hosting & Transfer Options

For a university team member running on her own Windows laptop:
1. **Google Drive / OneDrive Private Share** *(Fastest for 2-person FYP sharing)*:
   - Compress **only** the inference folders listed in Section 2 into two archives (`xlmr_final_selected_checkpoint.zip` and `e5_results_v2_1.zip`).
   - Share privately via link/email with your teammate.
2. **Private Hugging Face Model Repository** *(Alternative)*:
   - Upload the two inference folders to private HF Hub repos and download via `huggingface-hub` CLI (already included in `requirements-ai.txt`).

---

## 4. Configuring Model Paths on Another Windows Laptop

Extract the downloaded archives anywhere clean on Windows (for example under `C:\CivicAI-Models\`):

```text
C:\CivicAI-Models\
├── xlmr_final_selected_checkpoint\
│   ├── config.json
│   ├── model.safetensors
│   ├── selected_meta.json
│   ├── tokenizer.json
│   └── tokenizer_config.json
└── e5_results_v2_1\
    ├── model_config.json
    └── final_model\
        ├── config.json
        ├── model.safetensors
        ├── tokenizer.json
        ├── tokenizer_config.json
        ├── sentencepiece.bpe.model
        ├── modules.json
        └── 1_Pooling\
            └── config.json
```

Then update `backend/.env` (use forward slashes `/` on Windows to avoid escape issues):

```env
AI_TEXT_MODE="real"
AI_TEXT_MODEL_PATH="C:/CivicAI-Models/xlmr_final_selected_checkpoint"
AI_TEXT_CONFIDENCE_THRESHOLD=0.60
AI_TEXT_MAX_LENGTH=128

AI_DUPLICATE_MODE="real"
AI_DUPLICATE_MODEL_PATH="C:/CivicAI-Models/e5_results_v2_1"
AI_DUPLICATE_THRESHOLD=0.51
AI_DUPLICATE_MAX_LENGTH=192
AI_DUPLICATE_DATE_CONFLICT_DAYS=0
AI_DUPLICATE_SAME_CATEGORY_ONLY=true
AI_DUPLICATE_LOOKBACK_DAYS=90
AI_DUPLICATE_MAX_CANDIDATES=100
AI_DUPLICATE_TOP_K=5
```

> **Note on Cold-Start Loading:**  
> Both transformer checkpoints are loaded **lazily in read-only mode** (`local_files_only=True`) into memory on the first complaint classification preview or submission. On a CPU laptop, the first request may take **15–45 seconds**; the frontend submit flow intentionally uses a **120-second** request timeout (`complaintService.ts`) to accommodate cold start. Subsequent requests reuse the in-process cached singletons.

---

## 5. Installing AI Python Dependencies (CPU-Only PyTorch + scikit-learn)

Inside `backend/` with `venv` activated:

```powershell
pip install --index-url https://download.pytorch.org/whl/cpu torch==2.16.0
pip install -r requirements-ai.txt
```

This installs:
- `torch==2.16.0+cpu`, `transformers==5.27.1`, `safetensors==0.8.0`, `tokenizers==0.23.3`, `huggingface-hub==2.8.0` (needed for XLM-R & E5)
- `scikit-learn==1.10.0`, `numpy==2.5.5`, `scipy==1.18.1` (needed for DBSCAN geographic hotspot clustering)
