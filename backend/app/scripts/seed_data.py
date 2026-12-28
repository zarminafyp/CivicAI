"""Idempotent database seeding script for initial departments, categories, and admin user."""

import logging
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.logging_config import setup_logging
from app.core.security import hash_password
from app.models.category import Category
from app.models.department import Department
from app.models.enums import UserRole
from app.models.user import User

logger = logging.getLogger(__name__)


INITIAL_DEPARTMENTS: list[dict[str, str]] = [
    {
        "code": "PWD",
        "name": "Public Works & Roads Department",
        "description": "Handles road damage, potholes, pavements, and traffic infrastructure issues.",
    },
    {
        "code": "SWM",
        "name": "Solid Waste Management Department",
        "description": "Handles garbage collection, illegal dumping, and street cleanliness.",
    },
    {
        "code": "WSD",
        "name": "Water Supply Department",
        "description": "Handles water shortages, pipeline leaks, and water contamination.",
    },
    {
        "code": "SAN",
        "name": "Sewerage & Sanitation Department",
        "description": "Handles blocked drains, sewage overflow, and sanitation complaints.",
    },
    {
        "code": "STL",
        "name": "Street Lighting & Illumination Department",
        "description": "Handles faulty, broken, or missing streetlights.",
    },
    {
        "code": "ELC",
        "name": "Electricity & Power Liaison Department",
        "description": "Handles dangerous power lines, transformer faults, and public power hazards.",
    },
    {
        "code": "PSF",
        "name": "Public Safety & Civic Enforcement",
        "description": "Handles public hazards, encroachments, and civic safety concerns.",
    },
    {
        "code": "GEN",
        "name": "General Citizen Facilitation Cell",
        "description": "Handles uncategorized or multi-department civic complaints.",
    },
]

INITIAL_CATEGORIES: list[dict[str, str | int]] = [
    {
        "name": "Roads",
        "slug": "roads",
        "description": "Potholes, broken roads, damaged footpaths, and road maintenance.",
        "department_code": "PWD",
        "default_sla_hours": 72,
    },
    {
        "name": "Garbage",
        "slug": "garbage",
        "description": "Uncollected trash, overflowing bins, and illegal waste dumping.",
        "department_code": "SWM",
        "default_sla_hours": 24,
    },
    {
        "name": "Water",
        "slug": "water",
        "description": "Water supply disruption, leaking pipes, and contaminated water.",
        "department_code": "WSD",
        "default_sla_hours": 36,
    },
    {
        "name": "Sewerage",
        "slug": "sewerage",
        "description": "Overflowing manholes, blocked drains, and sewage leaks.",
        "department_code": "SAN",
        "default_sla_hours": 36,
    },
    {
        "name": "Streetlights",
        "slug": "streetlights",
        "description": "Non-functional, flickering, or damaged streetlights.",
        "department_code": "STL",
        "default_sla_hours": 48,
    },
    {
        "name": "Electricity",
        "slug": "electricity",
        "description": "Exposed cables, sparking poles, and neighborhood power faults.",
        "department_code": "ELC",
        "default_sla_hours": 24,
    },
    {
        "name": "Public Safety",
        "slug": "public-safety",
        "description": "Unsafe structures, open hazards, and urgent civic safety issues.",
        "department_code": "PSF",
        "default_sla_hours": 12,
    },
    {
        "name": "Other",
        "slug": "other",
        "description": "General civic complaints requiring manual triage.",
        "department_code": "GEN",
        "default_sla_hours": 72,
    },
]


@dataclass
class SeedSummary:
    """Counts of newly created records during a seed run."""

    departments_created: int = 0
    categories_created: int = 0
    admin_created: int = 0


def seed_departments(db: Session) -> tuple[dict[str, Department], int]:
    """Insert initial departments if missing and return code-to-Department mapping."""
    dept_by_code: dict[str, Department] = {}
    created = 0

    for item in INITIAL_DEPARTMENTS:
        existing = db.scalar(select(Department).where(Department.code == item["code"]))
        if existing is None:
            existing = Department(
                code=item["code"],
                name=item["name"],
                description=item["description"],
                is_active=True,
            )
            db.add(existing)
            db.flush()
            created += 1
        dept_by_code[item["code"]] = existing

    return dept_by_code, created


def seed_categories(db: Session, dept_by_code: dict[str, Department]) -> int:
    """Insert the eight initial configurable categories if missing."""
    created = 0

    for item in INITIAL_CATEGORIES:
        slug = str(item["slug"])
        existing = db.scalar(select(Category).where(Category.slug == slug))
        if existing is None:
            dept = dept_by_code[str(item["department_code"])]
            category = Category(
                name=str(item["name"]),
                slug=slug,
                description=str(item["description"]),
                default_department_id=dept.id,
                default_sla_hours=int(item["default_sla_hours"]),
                is_active=True,
            )
            db.add(category)
            db.flush()
            created += 1

    return created


def seed_admin_user(db: Session) -> int:
    """Create the initial admin account from environment variables if not present."""
    admin_email = settings.SEED_ADMIN_EMAIL.strip().lower()
    admin_password = settings.SEED_ADMIN_PASSWORD

    if not admin_email or not admin_password:
        raise ValueError(
            "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be configured in environment variables."
        )

    existing = db.scalar(select(User).where(User.email == admin_email))
    if existing is not None:
        return 0

    admin = User(
        full_name=settings.SEED_ADMIN_FULL_NAME,
        email=admin_email,
        phone=settings.SEED_ADMIN_PHONE,
        password_hash=hash_password(admin_password),
        role=UserRole.ADMIN,
        is_active=True,
    )
    db.add(admin)
    db.flush()
    return 1


def seed_all(db: Session) -> SeedSummary:
    """Run all idempotent seed steps within a transaction."""
    dept_by_code, dept_created = seed_departments(db)
    cat_created = seed_categories(db, dept_by_code)
    admin_created = seed_admin_user(db)
    db.commit()
    return SeedSummary(
        departments_created=dept_created,
        categories_created=cat_created,
        admin_created=admin_created,
    )


def main() -> None:
    """CLI entry point for seeding the PostgreSQL database."""
    setup_logging()
    db = SessionLocal()
    try:
        summary = seed_all(db)
        logger.info(
            "Seed completed successfully: departments_created=%d, categories_created=%d, admin_created=%d",
            summary.departments_created,
            summary.categories_created,
            summary.admin_created,
        )
    except (SQLAlchemyError, ValueError) as exc:
        db.rollback()
        logger.error("Database seeding failed: %s", exc)
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
