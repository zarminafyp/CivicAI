"""Tests for Phase 1 optional XLM-R / placeholder text classification integration."""

import hashlib
import math
from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.ai.providers.xlmr_text_classifier import (
    DEFAULT_MODEL_VERSION,
    EXPECTED_CATEGORIES,
    REAL_MODEL_NAME,
    _load_artifacts,
    classify_complaint_text_xlmr,
    clear_xlmr_cache,
    format_complaint_text,
)
from app.ai.schemas import AIProviderUnavailableError, TextClassificationResult
from app.core.config import Settings, settings
from app.core.database import get_db
from app.main import app
from app.models import AIAnalysis, Category, Complaint
from app.models.enums import AIAnalysisStatus, AITaskType
from app.scripts.seed_data import seed_all


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def ai_test_engine() -> Generator[Engine, None, None]:
    """Provide a PostgreSQL engine on the disposable automated test DB with migrations at head."""
    disposable_url = get_disposable_test_db_url()
    engine = create_engine(disposable_url, pool_pre_ping=True, future=True)
    verify_disposable_db_connection(engine)
    command.upgrade(build_disposable_alembic_config(), "head")
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture()
def db_session(ai_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide an isolated transactional DB session seeded with reference data."""
    connection = ai_test_engine.connect()
    transaction = connection.begin()
    testing_session_local = sessionmaker(
        bind=connection,
        autoflush=False,
        autocommit=False,
        join_transaction_mode="create_savepoint",
        class_=Session,
    )
    session = testing_session_local()
    seed_all(session)
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def api_client(
    db_session: Session,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated test DB session."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "AI_DUPLICATE_MODE", "off")

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _register_and_login_citizen(client: TestClient, email: str = "citizen.ai1@example.com") -> str:
    """Register and log in a citizen user, returning an access token."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Citizen AI Test",
            "email": email,
            "password": "StrongPassword123!",
        },
    )
    assert reg.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPassword123!"},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


def _get_category_id(db_session: Session, name: str) -> int:
    category = db_session.scalar(select(Category).where(Category.name == name))
    assert category is not None
    return category.id


def test_ai_settings_validation() -> None:
    """Settings normalize AI_TEXT_MODE and validate threshold and max_length ranges."""
    cfg = Settings(
        AI_TEXT_MODE=" REAL ",
        AI_TEXT_CONFIDENCE_THRESHOLD=0.72,
        AI_TEXT_MAX_LENGTH=128,
    )
    assert cfg.AI_TEXT_MODE == "real"
    assert cfg.AI_TEXT_CONFIDENCE_THRESHOLD == 0.72
    assert cfg.AI_TEXT_MAX_LENGTH == 128

    with pytest.raises(ValidationError):
        Settings(AI_TEXT_MODE="invalid")

    with pytest.raises(ValidationError):
        Settings(AI_TEXT_CONFIDENCE_THRESHOLD=1.2)

    with pytest.raises(ValidationError):
        Settings(AI_TEXT_MAX_LENGTH=1024)


def test_format_complaint_text_and_missing_checkpoint_guard(tmp_path: Path) -> None:
    """Formatting matches single-string input expectations and loader fails cleanly if unconfigured."""
    assert format_complaint_text("Broken road", "Deep pothole near school") == (
        "Broken road. Deep pothole near school"
    )
    assert format_complaint_text("Broken road!", "Near market") == "Broken road! Near market"

    with pytest.raises(AIProviderUnavailableError):
        _load_artifacts("")

    with pytest.raises(AIProviderUnavailableError):
        _load_artifacts(str(tmp_path / "missing_checkpoint"))


def test_complaint_submission_placeholder_mode_is_explicit(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Default placeholder mode never fabricates a model category suggestion on Complaint."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "placeholder")
    token = _register_and_login_citizen(api_client, "citizen.placeholder@example.com")
    roads_id = _get_category_id(db_session, "Roads")

    res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Deep pothole outside main gate",
            "description": "Vehicles are getting damaged every day because the road has collapsed.",
            "category_id": roads_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "address_text": "Sector G-10, Islamabad",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["category_id"] == roads_id
    assert data["ai_suggested_category_id"] is None

    analysis = data["ai_text_analysis"]
    assert analysis is not None
    assert analysis["is_placeholder"] is True
    assert analysis["mode"] == "placeholder"
    assert analysis["model_name"] == "placeholder-text-classifier"
    assert analysis["status"] == AIAnalysisStatus.COMPLETED.value
    assert analysis["predicted_label"] is None
    assert analysis["confidence_score"] is None
    assert analysis["above_threshold"] is False
    assert analysis["threshold_calibrated"] is False

    db_row = db_session.scalar(
        select(AIAnalysis).where(
            AIAnalysis.complaint_id == data["id"],
            AIAnalysis.task_type == AITaskType.TEXT_CLASSIFICATION,
        )
    )
    assert db_row is not None
    assert db_row.is_placeholder is True


def test_complaint_submission_off_mode_skips_ai(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """AI_TEXT_MODE='off' skips inference and creates no AIAnalysis record."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "off")
    token = _register_and_login_citizen(api_client, "citizen.off@example.com")
    roads_id = _get_category_id(db_session, "Roads")

    res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Street pavement broken",
            "description": "The sidewalk pavers have come loose near the bus stop.",
            "category_id": roads_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["ai_suggested_category_id"] is None
    assert data["ai_text_analysis"] is None
    rows = db_session.scalars(
        select(AIAnalysis).where(AIAnalysis.complaint_id == data["id"])
    ).all()
    assert rows == []


def test_mocked_real_xlmr_above_and_below_configurable_threshold(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Real predictions populate ai_suggested_category_id only at/above configured threshold."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "real")
    monkeypatch.setattr(settings, "AI_TEXT_CONFIDENCE_THRESHOLD", 0.65)
    token = _register_and_login_citizen(api_client, "citizen.real@example.com")
    roads_id = _get_category_id(db_session, "Roads")
    water_id = _get_category_id(db_session, "Water")

    def _high_conf_predictor(**_kwargs) -> TextClassificationResult:
        return TextClassificationResult(
            status=AIAnalysisStatus.COMPLETED,
            is_placeholder=False,
            model_name=REAL_MODEL_NAME,
            model_version=DEFAULT_MODEL_VERSION,
            predicted_label="Water",
            confidence_score=0.91,
            details={"mode": "real", "is_trained_model": True, "threshold_calibrated": False},
        )

    monkeypatch.setattr(
        "app.services.ai_text_service.classify_complaint_text_xlmr",
        _high_conf_predictor,
    )
    res_high = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Main water pipe leaking onto road",
            "description": "Clean drinking water is wasting continuously from the underground line.",
            "category_id": roads_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res_high.status_code == 201
    high_data = res_high.json()
    assert high_data["category_id"] == roads_id
    assert high_data["ai_suggested_category_id"] == water_id
    assert high_data["ai_text_analysis"]["is_placeholder"] is False
    assert high_data["ai_text_analysis"]["mode"] == "real"
    assert high_data["ai_text_analysis"]["predicted_label"] == "Water"
    assert high_data["ai_text_analysis"]["threshold_applied"] == 0.65
    assert high_data["ai_text_analysis"]["above_threshold"] is True
    assert high_data["ai_text_analysis"]["threshold_calibrated"] is False

    def _low_conf_predictor(**_kwargs) -> TextClassificationResult:
        return TextClassificationResult(
            status=AIAnalysisStatus.COMPLETED,
            is_placeholder=False,
            model_name=REAL_MODEL_NAME,
            model_version=DEFAULT_MODEL_VERSION,
            predicted_label="Water",
            confidence_score=0.58,
            details={"mode": "real", "is_trained_model": True, "threshold_calibrated": False},
        )

    monkeypatch.setattr(
        "app.services.ai_text_service.classify_complaint_text_xlmr",
        _low_conf_predictor,
    )
    res_low = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Standing water on street corner",
            "description": "There is stagnant water near the corner shop since yesterday evening.",
            "category_id": roads_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res_low.status_code == 201
    low_data = res_low.json()
    assert low_data["ai_suggested_category_id"] is None
    assert low_data["ai_text_analysis"]["status"] == AIAnalysisStatus.COMPLETED.value
    assert low_data["ai_text_analysis"]["predicted_label"] == "Water"
    assert low_data["ai_text_analysis"]["above_threshold"] is False


def test_real_inference_failure_records_failed_status_without_breaking_submission(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Missing ML runtime or checkpoint failure records FAILED AIAnalysis and still creates complaint."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "real")
    monkeypatch.setattr(settings, "AI_TEXT_MODEL_PATH", "")
    token = _register_and_login_citizen(api_client, "citizen.fail@example.com")
    roads_id = _get_category_id(db_session, "Roads")

    res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Collapsed culvert near market",
            "description": "The culvert slab has cracked and traffic cannot cross safely.",
            "category_id": roads_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["ai_suggested_category_id"] is None
    analysis = data["ai_text_analysis"]
    assert analysis is not None
    assert analysis["is_placeholder"] is False
    assert analysis["status"] == AIAnalysisStatus.FAILED.value
    assert analysis["error_message"]
    assert "D:" not in analysis["error_message"]
    assert "\\" not in analysis["error_message"]


def test_real_runtime_inference_exception_isolation_and_sanitization(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Runtime exception during model inference never leaks internal paths or fails submission."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "real")
    token = _register_and_login_citizen(api_client, "citizen.runtimefail@example.com")
    roads_id = _get_category_id(db_session, "Roads")

    def _exploding_inference(**_kwargs) -> TextClassificationResult:
        raise RuntimeError(r"Internal error at D:\private\checkpoint\model.safetensors")

    monkeypatch.setattr(
        "app.services.ai_text_service.classify_complaint_text_xlmr",
        _exploding_inference,
    )

    res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Cracked bridge expansion joint",
            "description": "Heavy vibration is damaging vehicles crossing the overpass.",
            "category_id": roads_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["ai_suggested_category_id"] is None
    analysis = data["ai_text_analysis"]
    assert analysis is not None
    assert analysis["is_placeholder"] is False
    assert analysis["status"] == AIAnalysisStatus.FAILED.value
    assert analysis["error_message"] == "AI text classification failed during inference."
    assert "D:" not in analysis["error_message"]
    assert "private" not in analysis["error_message"]


_LIVE_CHECKPOINT_DIR = Path(
    r"D:\New folder\Ai models\xlm_roberta_optimization_v2\final_selected_checkpoint"
)
_EXPECTED_CHECKPOINT_SHA256 = {
    "config.json": "ED2F18687B3A2AAAE0834AF8738A7936E18774A6A421A03EC673F5F079275F7D",
    "model.safetensors": "923EE5DE75B80E1E2D4FB006BD9C946D362A71E2AF4C402BEB5ECE8A47E81E09",
    "selected_meta.json": "E95B5D00BCB83206BCCA853C2CF3C3BD0C71EA3AEF1B475A2FA9BB3A5A5F67CE",
    "tokenizer.json": "19FFC61F7CB57AA8C419FA9D2409C2AF1ABF4A92BA5A12C60A09CAFA5A59C9B1",
    "tokenizer_config.json": "5D84C938D902DBD684AF806CCC920E4C99812D897B0F271EEBF856361A4337F6",
}


def test_live_xlmr_checkpoint_loading_singleton_and_integrity(db_session: Session) -> None:
    """Actual local XLM-R checkpoint loads read-only once and matches 8 backend categories."""
    assert _LIVE_CHECKPOINT_DIR.is_dir(), f"Missing checkpoint directory: {_LIVE_CHECKPOINT_DIR}"

    clear_xlmr_cache()
    first = _load_artifacts(str(_LIVE_CHECKPOINT_DIR))
    second = _load_artifacts(str(_LIVE_CHECKPOINT_DIR))
    assert first is second
    assert first.model_version == "exp03_lr3e5_wd001_s42_s1024"
    assert first.load_ms > 0
    assert set(first.id2label.values()) == EXPECTED_CATEGORIES

    db_categories = {
        cat.name for cat in db_session.scalars(select(Category).where(Category.is_active.is_(True))).all()
    }
    assert db_categories == set(first.id2label.values())

    for filename, expected_hash in _EXPECTED_CHECKPOINT_SHA256.items():
        actual_hash = hashlib.sha256((_LIVE_CHECKPOINT_DIR / filename).read_bytes()).hexdigest().upper()
        assert actual_hash == expected_hash, f"Checkpoint file modified: {filename}"


@pytest.mark.parametrize(
    ("lang_tag", "title", "description"),
    [
        (
            "en",
            "Main water pipeline burst on bank road",
            "Clean drinking water has been flooding the street outside the school since early morning.",
        ),
        (
            "roman_ur",
            "Gali number 4 mein kachra jama hai",
            "Teen din se kooda uthanay wali gari nahi aayi aur har taraf badbu phail rahi hai.",
        ),
        (
            "ur",
            "محلے کی سٹریٹ لائٹس بند ہیں",
            "رات کے وقت پوری گلی میں اندھیرا ہوتا ہے اور تمام کھمبوں کی بتیاں خراب پڑی ہیں۔",
        ),
    ],
)
def test_live_xlmr_multilingual_api_inference_and_routing_safety(
    lang_tag: str,
    title: str,
    description: str,
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Live XLM-R classifies English, Roman Urdu, and Urdu complaints without altering routing."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "real")
    monkeypatch.setattr(settings, "AI_TEXT_MODEL_PATH", str(_LIVE_CHECKPOINT_DIR))
    monkeypatch.setattr(settings, "AI_TEXT_MAX_LENGTH", 128)
    monkeypatch.setattr(settings, "AI_TEXT_CONFIDENCE_THRESHOLD", 0.60)

    token = _register_and_login_citizen(api_client, f"citizen.live.{lang_tag}@example.com")
    # Deliberately submit under 'Other' (GEN) to prove citizen category/department are never overridden.
    other_cat = db_session.scalar(select(Category).where(Category.name == "Other"))
    assert other_cat is not None

    res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": title,
            "description": description,
            "category_id": other_cat.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "address_text": "Saddar, Rawalpindi",
        },
    )
    assert res.status_code == 201
    data = res.json()

    # Citizen selection and department routing must remain unchanged.
    assert data["category_id"] == other_cat.id
    assert data["department_id"] == other_cat.default_department_id

    analysis = data["ai_text_analysis"]
    assert analysis is not None
    assert analysis["is_placeholder"] is False
    assert analysis["mode"] == "real"
    assert analysis["model_name"] == REAL_MODEL_NAME
    assert analysis["model_version"] == "exp03_lr3e5_wd001_s42_s1024"
    assert analysis["status"] == AIAnalysisStatus.COMPLETED.value
    assert analysis["predicted_label"] in EXPECTED_CATEGORIES
    assert 0.0 <= analysis["confidence_score"] <= 1.0
    assert analysis["threshold_applied"] == 0.60
    assert analysis["threshold_calibrated"] is False
    assert isinstance(analysis["inference_ms"], float) and analysis["inference_ms"] > 0.0
    assert isinstance(analysis["top_probabilities"], list) and len(analysis["top_probabilities"]) == 3

    db_row = db_session.scalar(
        select(AIAnalysis).where(
            AIAnalysis.complaint_id == data["id"],
            AIAnalysis.task_type == AITaskType.TEXT_CLASSIFICATION,
        )
    )
    assert db_row is not None
    assert db_row.is_placeholder is False
    assert db_row.details is not None
    all_probs = db_row.details["all_probabilities"]
    assert set(all_probs.keys()) == EXPECTED_CATEGORIES
    assert all(math.isfinite(p) and 0.0 <= p <= 1.0 for p in all_probs.values())
    assert sum(all_probs.values()) == pytest.approx(1.0, abs=1e-4)

    if analysis["above_threshold"]:
        expected_cat = db_session.scalar(
            select(Category).where(Category.name == analysis["predicted_label"])
        )
        assert expected_cat is not None
        assert data["ai_suggested_category_id"] == expected_cat.id
    else:
        assert data["ai_suggested_category_id"] is None


def test_live_xlmr_configurable_threshold_gating(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Real XLM-R populates ai_suggested_category_id only when confidence meets configured threshold."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "real")
    monkeypatch.setattr(settings, "AI_TEXT_MODEL_PATH", str(_LIVE_CHECKPOINT_DIR))
    monkeypatch.setattr(settings, "AI_TEXT_MAX_LENGTH", 128)

    title = "Live high-voltage electric wire sparking on pole"
    description = "Bare electric cables on the transformer pole are sparking dangerously near houses."
    direct = classify_complaint_text_xlmr(
        title=title,
        description=description,
        model_path=str(_LIVE_CHECKPOINT_DIR),
        max_length=128,
    )
    assert direct.confidence_score is not None
    assert 0.0 < direct.confidence_score <= 1.0

    token = _register_and_login_citizen(api_client, "citizen.livethresh@example.com")
    other_cat = db_session.scalar(select(Category).where(Category.name == "Other"))
    assert other_cat is not None

    # Set threshold strictly above the live prediction's confidence -> must suppress suggestion.
    high_cutoff = min(1.0, direct.confidence_score + 0.05) if direct.confidence_score < 0.999999 else 1.0
    if direct.confidence_score < high_cutoff:
        monkeypatch.setattr(settings, "AI_TEXT_CONFIDENCE_THRESHOLD", high_cutoff)
        res_below = api_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "title": title,
                "description": description,
                "category_id": other_cat.id,
                "latitude": 33.6844,
                "longitude": 73.0479,
            },
        )
        assert res_below.status_code == 201
        below_data = res_below.json()
        assert below_data["ai_suggested_category_id"] is None
        assert below_data["ai_text_analysis"]["above_threshold"] is False

    # Set threshold below live prediction -> must populate ai_suggested_category_id.
    low_cutoff = max(0.0, direct.confidence_score - 0.10)
    monkeypatch.setattr(settings, "AI_TEXT_CONFIDENCE_THRESHOLD", low_cutoff)
    res_above = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": title,
            "description": description,
            "category_id": other_cat.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res_above.status_code == 201
    above_data = res_above.json()
    predicted_cat = db_session.scalar(
        select(Category).where(Category.name == above_data["ai_text_analysis"]["predicted_label"])
    )
    assert predicted_cat is not None
    assert above_data["ai_suggested_category_id"] == predicted_cat.id
    assert above_data["ai_text_analysis"]["above_threshold"] is True


def test_ai_persistence_sqlalchemy_error_logs_and_preserves_committed_complaint(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """SQLAlchemyError in AI savepoint is logged, rolled back safely, and leaves complaint intact."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "placeholder")
    token = _register_and_login_citizen(api_client, "citizen.dberr@example.com")
    roads_id = _get_category_id(db_session, "Roads")

    original_flush = db_session.flush

    def _failing_ai_flush(*args, **kwargs) -> None:
        if any(isinstance(obj, AIAnalysis) for obj in db_session.new):
            raise OperationalError("INSERT INTO ai_analyses ...", {}, Exception("simulated DB failure"))
        return original_flush(*args, **kwargs)

    monkeypatch.setattr(db_session, "flush", _failing_ai_flush)

    logged_calls: list[tuple[object, ...]] = []
    from app.services import ai_text_service

    original_logger_exception = ai_text_service.logger.exception

    def _capture_exception(msg: object, *args: object, **kwargs: object) -> None:
        logged_calls.append((msg, *args))
        original_logger_exception(msg, *args, **kwargs)

    monkeypatch.setattr(ai_text_service.logger, "exception", _capture_exception)

    res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Damaged road divider",
            "description": "Concrete divider blocks have shifted into the fast lane.",
            "category_id": roads_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )

    assert res.status_code == 201
    data = res.json()
    assert data["ai_suggested_category_id"] is None
    assert data["ai_text_analysis"] is None
    assert len(logged_calls) == 1
    assert "Database error while persisting AI text analysis" in str(logged_calls[0][0])

    persisted_complaint = db_session.scalar(
        select(Complaint).where(Complaint.id == data["id"])
    )
    assert persisted_complaint is not None
    persisted_ai = db_session.scalars(
        select(AIAnalysis).where(AIAnalysis.complaint_id == data["id"])
    ).all()
    assert persisted_ai == []


def test_classify_preview_auth_validation_and_zero_db_side_effects(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Preview endpoint enforces Citizen RBAC, validates text, handles off/placeholder modes, and writes nothing."""
    from app.core.security import hash_password
    from app.models import DuplicateMatch, User
    from app.models.enums import UserRole

    # Unauthenticated -> 401
    assert (
        api_client.post(
            "/api/v1/complaints/classify-preview",
            json={"title": "Deep pothole", "description": "Dangerous pothole near school gate."},
        ).status_code
        == 401
    )

    # Admin / non-Citizen -> 403
    admin_user = User(
        email="admin.preview.rbac@example.com",
        password_hash=hash_password("AdminPass123!"),
        full_name="Preview Admin",
        role=UserRole.ADMIN,
        is_active=True,
    )
    db_session.add(admin_user)
    db_session.flush()
    admin_token = api_client.post(
        "/api/v1/auth/login",
        json={"email": "admin.preview.rbac@example.com", "password": "AdminPass123!"},
    ).json()["access_token"]
    assert (
        api_client.post(
            "/api/v1/complaints/classify-preview",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"title": "Deep pothole", "description": "Dangerous pothole near school gate."},
        ).status_code
        == 403
    )

    token = _register_and_login_citizen(api_client, "citizen.preview.val@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Validation checks -> 422
    assert (
        api_client.post(
            "/api/v1/complaints/classify-preview",
            headers=headers,
            json={"title": "abc", "description": "Valid long description text."},
        ).status_code
        == 422
    )
    assert (
        api_client.post(
            "/api/v1/complaints/classify-preview",
            headers=headers,
            json={"title": "Valid Title", "description": "too short"},
        ).status_code
        == 422
    )

    # AI_TEXT_MODE="off" -> graceful unavailable response
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "off")
    off_res = api_client.post(
        "/api/v1/complaints/classify-preview",
        headers=headers,
        json={"title": "Broken streetlight", "description": "Streetlight on Street 4 has been dark all week."},
    )
    assert off_res.status_code == 200
    off_body = off_res.json()
    assert off_body["available"] is False
    assert off_body["status"] == "skipped"
    assert off_body["predicted_category_id"] is None

    # AI_TEXT_MODE="placeholder" -> graceful unavailable response
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "placeholder")
    ph_res = api_client.post(
        "/api/v1/complaints/classify-preview",
        headers=headers,
        json={"title": "Broken streetlight", "description": "Streetlight on Street 4 has been dark all week."},
    )
    assert ph_res.status_code == 200
    ph_body = ph_res.json()
    assert ph_body["available"] is False
    assert ph_body["is_placeholder"] is True
    assert ph_body["predicted_category_id"] is None

    # Zero complaints, AI analyses, or duplicate matches created
    assert db_session.scalars(select(Complaint)).all() == []
    assert db_session.scalars(select(AIAnalysis)).all() == []
    assert db_session.scalars(select(DuplicateMatch)).all() == []


def test_classify_preview_model_error_falls_back_gracefully(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Missing/broken model checkpoint in preview mode returns safe fallback without crashing or writing DB rows."""
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "real")
    monkeypatch.setattr(settings, "AI_TEXT_MODEL_PATH", "D:/nonexistent_xlmr_preview_model_dir")
    clear_xlmr_cache()
    token = _register_and_login_citizen(api_client, "citizen.preview.fail@example.com")

    res = api_client.post(
        "/api/v1/complaints/classify-preview",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Severe water leakage",
            "description": "Main water supply pipe burst near the corner shop.",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["available"] is False
    assert body["status"] == "failed"
    assert body["predicted_category_id"] is None
    assert "nonexistent_xlmr_preview_model_dir" not in (body.get("message") or "")
    assert db_session.scalars(select(Complaint)).all() == []
    assert db_session.scalars(select(AIAnalysis)).all() == []


def test_classify_preview_real_xlmr_english_urdu_roman_urdu_and_submission_preservation(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Real XLM-R checkpoint classifies English, Urdu, and Roman Urdu in preview without touching DB or routing."""
    checkpoint = Path(settings.AI_TEXT_MODEL_PATH) if settings.AI_TEXT_MODEL_PATH else None
    if not checkpoint or not checkpoint.is_dir():
        pytest.skip("Configured real XLM-RoBERTa checkpoint directory is unavailable.")

    monkeypatch.setattr(settings, "AI_TEXT_MODE", "real")
    clear_xlmr_cache()
    token = _register_and_login_citizen(api_client, "citizen.preview.real@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    cases = [
        (
            "English",
            "Large pothole on main road",
            "Deep broken road crater near Sector F-8 intersection causing traffic hazard.",
            "Roads",
        ),
        (
            "Urdu",
            "پانی کی پائپ لائن پھٹ گئی ہے",
            "گلی میں پینے کے صاف پانی کا پائپ لیک ہو رہا ہے اور سارا پانی سڑک پر بہہ رہا ہے۔",
            "Water",
        ),
        (
            "Roman Urdu",
            "Gali mein kachra aur gandagi jama hai",
            "Hamare mohalle ke bahar kachra aur garbage bohat dino se uthaya nahi gaya badboo aa rahi hai.",
            "Garbage",
        ),
    ]

    for lang_label, title_text, desc_text, expected_cat in cases:
        res = api_client.post(
            "/api/v1/complaints/classify-preview",
            headers=headers,
            json={"title": title_text, "description": desc_text},
        )
        assert res.status_code == 200, f"{lang_label} preview failed: {res.text}"
        body = res.json()
        assert body["available"] is True, f"{lang_label} returned unavailable: {body}"
        assert body["mode"] == "real"
        assert body["is_placeholder"] is False
        assert body["predicted_category"] == expected_cat, f"{lang_label} got {body}"
        expected_id = _get_category_id(db_session, expected_cat)
        assert body["predicted_category_id"] == expected_id
        assert isinstance(body["confidence_score"], float) and 0.0 <= body["confidence_score"] <= 1.0
        assert len(body["top_predictions"]) >= 1

    # Confirm ZERO DB side effects from all 3 previews
    assert db_session.scalars(select(Complaint)).all() == []
    assert db_session.scalars(select(AIAnalysis)).all() == []

    # Manual citizen selection (Electricity) overrides AI preview (Garbage) for actual department routing
    electricity_id = _get_category_id(db_session, "Electricity")
    electricity_cat = db_session.scalar(select(Category).where(Category.id == electricity_id))
    assert electricity_cat is not None

    create_res = api_client.post(
        "/api/v1/complaints",
        headers=headers,
        json={
            "title": "Gali mein kachra aur gandagi jama hai",
            "description": "Hamare mohalle ke bahar kachra aur garbage bohat dino se uthaya nahi gaya badboo aa rahi hai.",
            "category_id": electricity_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["category_id"] == electricity_id
    assert created["department_id"] == electricity_cat.default_department_id
    assert created["ai_text_analysis"]["predicted_label"] == "Garbage"
