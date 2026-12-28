"""SQLAlchemy ORM model for citizen complaints."""

from datetime import date, datetime
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Index,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import ComplaintStatus, PriorityLevel

if TYPE_CHECKING:
    from app.models.ai_analysis import AIAnalysis
    from app.models.assignment import ComplaintAssignment
    from app.models.category import Category
    from app.models.complaint_history import ComplaintHistory
    from app.models.complaint_image import ComplaintImage
    from app.models.department import Department
    from app.models.duplicate_match import DuplicateMatch
    from app.models.feedback import Feedback
    from app.models.notification import Notification
    from app.models.resolution import Resolution
    from app.models.user import User


class Complaint(Base):
    """Core citizen complaint entity storing details, GPS coordinates, routing, and SLA state."""

    __tablename__ = "complaints"
    __table_args__ = (
        CheckConstraint(
            "latitude >= -90.0 AND latitude <= 90.0",
            name="ck_complaints_latitude_range",
        ),
        CheckConstraint(
            "longitude >= -180.0 AND longitude <= 180.0",
            name="ck_complaints_longitude_range",
        ),
        Index("ix_complaints_geo_coords", "latitude", "longitude"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    tracking_id: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)

    citizen_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    category_id: Mapped[int] = mapped_column(
        ForeignKey("categories.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    department_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    assigned_officer_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    address_text: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    incident_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True, index=True)

    status: Mapped[ComplaintStatus] = mapped_column(
        SAEnum(ComplaintStatus, native_enum=False, length=30),
        nullable=False,
        default=ComplaintStatus.SUBMITTED,
        index=True,
    )

    ai_suggested_category_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("categories.id", ondelete="SET NULL"),
        nullable=True,
    )
    ai_suggested_priority: Mapped[Optional[PriorityLevel]] = mapped_column(
        SAEnum(PriorityLevel, native_enum=False, length=20),
        nullable=True,
    )
    final_priority: Mapped[Optional[PriorityLevel]] = mapped_column(
        SAEnum(PriorityLevel, native_enum=False, length=20),
        nullable=True,
        index=True,
    )
    is_priority_overridden: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    priority_override_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    due_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_escalated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false", index=True
    )
    escalated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    citizen: Mapped["User"] = relationship(
        "User",
        back_populates="submitted_complaints",
        foreign_keys=[citizen_id],
    )
    assigned_officer: Mapped[Optional["User"]] = relationship(
        "User",
        back_populates="assigned_complaints",
        foreign_keys=[assigned_officer_id],
    )
    category: Mapped["Category"] = relationship(
        "Category",
        back_populates="complaints",
        foreign_keys=[category_id],
    )
    ai_suggested_category: Mapped[Optional["Category"]] = relationship(
        "Category",
        foreign_keys=[ai_suggested_category_id],
    )
    department: Mapped[Optional["Department"]] = relationship(
        "Department",
        back_populates="complaints",
    )

    images: Mapped[List["ComplaintImage"]] = relationship(
        "ComplaintImage",
        back_populates="complaint",
        cascade="all, delete-orphan",
    )
    ai_analyses: Mapped[List["AIAnalysis"]] = relationship(
        "AIAnalysis",
        back_populates="complaint",
        cascade="all, delete-orphan",
    )
    duplicate_matches: Mapped[List["DuplicateMatch"]] = relationship(
        "DuplicateMatch",
        back_populates="complaint",
        foreign_keys="DuplicateMatch.complaint_id",
        cascade="all, delete-orphan",
    )
    assignments: Mapped[List["ComplaintAssignment"]] = relationship(
        "ComplaintAssignment",
        back_populates="complaint",
        cascade="all, delete-orphan",
    )
    history: Mapped[List["ComplaintHistory"]] = relationship(
        "ComplaintHistory",
        back_populates="complaint",
        cascade="all, delete-orphan",
    )
    resolutions: Mapped[List["Resolution"]] = relationship(
        "Resolution",
        back_populates="complaint",
        cascade="all, delete-orphan",
    )
    feedback_entries: Mapped[List["Feedback"]] = relationship(
        "Feedback",
        back_populates="complaint",
        cascade="all, delete-orphan",
    )
    notifications: Mapped[List["Notification"]] = relationship(
        "Notification",
        back_populates="complaint",
    )
