"""Phase 2 database, migration, seed, constraint, and CRUD tests against isolated test DB."""

from collections.abc import Generator
from datetime import datetime, timezone

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.security import verify_password
from app.models import (
    AIAnalysis,
    Category,
    Complaint,
    ComplaintAssignment,
    ComplaintHistory,
    ComplaintImage,
    Department,
    DuplicateMatch,
    Feedback,
    Notification,
    Resolution,
    User,
)
from app.models.enums import (
    AIAnalysisStatus,
    AITaskType,
    ComplaintActionType,
    ComplaintStatus,
    DuplicateReviewStatus,
    ImagePurpose,
    PriorityLevel,
    UserRole,
)
from app.scripts.seed_data import seed_all

EXPECTED_TABLES = {
    "users",
    "departments",
    "categories",
    "complaints",
    "complaint_images",
    "ai_analyses",
    "duplicate_matches",
    "complaint_assignments",
    "complaint_history",
    "resolutions",
    "feedback",
    "notifications",
}


from tests.conftest import (
    assert_safe_disposable_db_url,
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def test_engine() -> Generator[Engine, None, None]:
    """Provide a PostgreSQL engine on the disposable automated test DB with migrations applied."""
    disposable_url = get_disposable_test_db_url()
    engine = create_engine(disposable_url, pool_pre_ping=True, future=True)
    verify_disposable_db_connection(engine)

    # Verify Alembic downgrade/upgrade migration lifecycle ONLY on the verified disposable DB
    alembic_cfg = build_disposable_alembic_config()
    command.downgrade(alembic_cfg, "base")
    command.upgrade(alembic_cfg, "head")

    try:
        yield engine
    finally:
        engine.dispose()


def test_disposable_database_guard_blocks_protected_databases() -> None:
    """Guardrail must refuse running automated/destructive tests on complaint_db or complaint_test_db."""
    for protected_url in (settings.DATABASE_URL, settings.TEST_DATABASE_URL):
        with pytest.raises(RuntimeError, match="Refusing"):
            assert_safe_disposable_db_url(protected_url)


@pytest.fixture()
def db_session(test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional session rolled back after each test."""
    connection = test_engine.connect()
    transaction = connection.begin()
    testing_session_local = sessionmaker(
        bind=connection,
        autoflush=False,
        autocommit=False,
        join_transaction_mode="create_savepoint",
        class_=Session,
    )
    session = testing_session_local()
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


def test_database_connection_and_session(test_engine: Engine, db_session: Session) -> None:
    """Verify PostgreSQL test DB connectivity and working SQLAlchemy session."""
    with test_engine.connect() as conn:
        result = conn.execute(text("SELECT 1")).scalar_one()
        assert result == 1

    session_result = db_session.execute(text("SELECT 1")).scalar_one()
    assert session_result == 1


def test_all_12_tables_created_by_alembic(test_engine: Engine) -> None:
    """Verify Alembic created all 12 expected domain tables."""
    inspector = inspect(test_engine)
    tables = set(inspector.get_table_names())
    assert EXPECTED_TABLES.issubset(tables)
    assert "alembic_version" in tables


def test_seed_data_and_duplicate_prevention(db_session: Session) -> None:
    """Verify seed script inserts 8 departments, 8 categories, 1 admin and is idempotent."""
    first_run = seed_all(db_session)
    assert first_run.departments_created == 8
    assert first_run.categories_created == 8
    assert first_run.admin_created == 1

    departments = db_session.scalars(select(Department)).all()
    categories = db_session.scalars(select(Category)).all()
    admin = db_session.scalar(
        select(User).where(User.email == settings.SEED_ADMIN_EMAIL.strip().lower())
    )

    assert len(departments) == 8
    assert len(categories) == 8
    assert admin is not None
    assert admin.role == UserRole.ADMIN
    assert admin.password_hash != settings.SEED_ADMIN_PASSWORD
    assert verify_password(settings.SEED_ADMIN_PASSWORD, admin.password_hash)

    # Second run inside the same database state must create zero duplicate rows
    second_run = seed_all(db_session)
    assert second_run.departments_created == 0
    assert second_run.categories_created == 0
    assert second_run.admin_created == 0


def test_foreign_key_relationships_and_crud(db_session: Session) -> None:
    """Verify full 12-table CRUD operations and foreign-key relationship navigation."""
    seed_all(db_session)

    water_category = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_category is not None

    citizen = User(
        full_name="Ali Raza",
        email="ali.citizen@example.com",
        phone="+92-300-1112233",
        address="Street 4, Sector G-10",
        password_hash="hashed-secret",
        role=UserRole.CITIZEN,
    )
    officer = User(
        full_name="Sara Khan",
        email="sara.officer@example.com",
        phone="+92-300-4445566",
        password_hash="hashed-secret",
        role=UserRole.OFFICER,
        department_id=water_category.default_department_id,
    )
    db_session.add_all([citizen, officer])
    db_session.flush()

    complaint_1 = Complaint(
        tracking_id="CMP-2026-00001",
        citizen_id=citizen.id,
        category_id=water_category.id,
        department_id=water_category.default_department_id,
        assigned_officer_id=officer.id,
        title="Main water pipe burst near market",
        description="Clean water is leaking onto the main street since morning.",
        latitude=33.6844,
        longitude=73.0479,
        address_text="G-10 Markaz",
        status=ComplaintStatus.ASSIGNED,
        ai_suggested_priority=PriorityLevel.HIGH,
        final_priority=PriorityLevel.HIGH,
    )
    complaint_2 = Complaint(
        tracking_id="CMP-2026-00002",
        citizen_id=citizen.id,
        category_id=water_category.id,
        department_id=water_category.default_department_id,
        title="Water pipeline leak in G-10",
        description="Burst pipe wasting water near G-10 market.",
        latitude=33.6845,
        longitude=73.0480,
        status=ComplaintStatus.SUBMITTED,
    )
    db_session.add_all([complaint_1, complaint_2])
    db_session.flush()

    image = ComplaintImage(
        complaint_id=complaint_1.id,
        uploaded_by_id=citizen.id,
        image_purpose=ImagePurpose.COMPLAINT_EVIDENCE,
        original_filename="pipe.jpg",
        stored_filename="uuid-pipe.jpg",
        file_path="uploads/uuid-pipe.jpg",
        content_type="image/jpeg",
        file_size_bytes=20480,
    )
    analysis = AIAnalysis(
        complaint_id=complaint_1.id,
        task_type=AITaskType.TEXT_CLASSIFICATION,
        model_name="placeholder-xlm-roberta",
        model_version="0.1.0",
        is_placeholder=True,
        status=AIAnalysisStatus.COMPLETED,
        predicted_label="Water",
        confidence_score=None,
        details={"note": "Placeholder result"},
        analyzed_at=datetime.now(timezone.utc),
    )
    dup_match = DuplicateMatch(
        complaint_id=complaint_2.id,
        matched_complaint_id=complaint_1.id,
        similarity_score=0.91,
        model_name="placeholder-sentence-transformers",
        is_placeholder=True,
        review_status=DuplicateReviewStatus.FLAGGED,
    )
    assignment = ComplaintAssignment(
        complaint_id=complaint_1.id,
        department_id=water_category.default_department_id,
        officer_id=officer.id,
        assignment_reason="Mapped from Water category",
        is_current=True,
    )
    history = ComplaintHistory(
        complaint_id=complaint_1.id,
        actor_id=officer.id,
        action_type=ComplaintActionType.ASSIGNED,
        old_value=ComplaintStatus.SUBMITTED,
        new_value=ComplaintStatus.ASSIGNED,
        remarks="Assigned to field officer",
    )
    resolution = Resolution(
        complaint_id=complaint_1.id,
        officer_id=officer.id,
        resolution_notes="Replaced damaged valve and restored supply.",
        action_taken="Valve replacement completed",
    )
    db_session.add_all([image, analysis, dup_match, assignment, history, resolution])
    db_session.flush()

    feedback = Feedback(
        complaint_id=complaint_1.id,
        resolution_id=resolution.id,
        citizen_id=citizen.id,
        rating=5,
        comments="Fixed quickly!",
    )
    notification = Notification(
        user_id=citizen.id,
        complaint_id=complaint_1.id,
        title="Complaint Assigned",
        message="Your complaint CMP-2026-00001 has been assigned.",
        notification_type="assignment",
    )
    db_session.add_all([feedback, notification])
    db_session.flush()

    # Read & verify relationship navigation
    fetched = db_session.scalar(select(Complaint).where(Complaint.id == complaint_1.id))
    assert fetched is not None
    assert fetched.citizen.email == "ali.citizen@example.com"
    assert fetched.assigned_officer is not None
    assert fetched.assigned_officer.email == "sara.officer@example.com"
    assert len(fetched.images) == 1
    assert len(fetched.ai_analyses) == 1
    assert len(fetched.assignments) == 1
    assert len(fetched.history) == 1
    assert len(fetched.resolutions) == 1
    assert len(fetched.feedback_entries) == 1

    # Update test
    fetched.status = ComplaintStatus.RESOLVED
    db_session.flush()
    assert fetched.status == ComplaintStatus.RESOLVED

    # Delete test (deleting complaint_2 removes its DuplicateMatch row via cascade)
    db_session.delete(complaint_2)
    db_session.flush()
    remaining_dups = db_session.scalars(
        select(DuplicateMatch).where(DuplicateMatch.complaint_id == complaint_2.id)
    ).all()
    assert len(remaining_dups) == 0


def test_unique_and_check_constraints(db_session: Session) -> None:
    """Verify unique constraints and domain check constraints are enforced by PostgreSQL."""
    seed_all(db_session)

    # Duplicate email must fail
    user1 = User(
        full_name="User One",
        email="unique.test@example.com",
        password_hash="hash1",
        role=UserRole.CITIZEN,
    )
    user2 = User(
        full_name="User Two",
        email="unique.test@example.com",
        password_hash="hash2",
        role=UserRole.CITIZEN,
    )
    db_session.add(user1)
    db_session.flush()

    with pytest.raises(IntegrityError):
        db_session.add(user2)
        db_session.flush()
    db_session.rollback()

    # Invalid feedback rating outside 1..5 must fail
    seed_all(db_session)
    water_category = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_category is not None

    citizen = User(
        full_name="Constraint Citizen",
        email="constraint.citizen@example.com",
        password_hash="hash",
        role=UserRole.CITIZEN,
    )
    db_session.add(citizen)
    db_session.flush()

    complaint = Complaint(
        tracking_id="CMP-2026-99999",
        citizen_id=citizen.id,
        category_id=water_category.id,
        title="Broken pipe",
        description="Test description",
        latitude=33.68,
        longitude=73.04,
    )
    db_session.add(complaint)
    db_session.flush()

    bad_feedback = Feedback(
        complaint_id=complaint.id,
        citizen_id=citizen.id,
        rating=6,
        comments="Invalid rating",
    )
    with pytest.raises(IntegrityError):
        db_session.add(bad_feedback)
        db_session.flush()
    db_session.rollback()
