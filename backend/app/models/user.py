"""SQLAlchemy ORM model for users (citizens, officers, and admins)."""

from datetime import datetime
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import Boolean, DateTime, Enum as SAEnum, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import UserRole

if TYPE_CHECKING:
    from app.models.assignment import ComplaintAssignment
    from app.models.complaint import Complaint
    from app.models.department import Department
    from app.models.feedback import Feedback
    from app.models.notification import Notification
    from app.models.resolution import Resolution


class User(Base):
    """User account supporting citizen, officer, and admin roles plus citizen profile details."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, native_enum=False, length=20),
        nullable=False,
        default=UserRole.CITIZEN,
        index=True,
    )
    department_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    department: Mapped[Optional["Department"]] = relationship(
        "Department", back_populates="officers"
    )
    submitted_complaints: Mapped[List["Complaint"]] = relationship(
        "Complaint",
        back_populates="citizen",
        foreign_keys="Complaint.citizen_id",
    )
    assigned_complaints: Mapped[List["Complaint"]] = relationship(
        "Complaint",
        back_populates="assigned_officer",
        foreign_keys="Complaint.assigned_officer_id",
    )
    officer_assignments: Mapped[List["ComplaintAssignment"]] = relationship(
        "ComplaintAssignment",
        back_populates="officer",
        foreign_keys="ComplaintAssignment.officer_id",
    )
    resolutions: Mapped[List["Resolution"]] = relationship(
        "Resolution", back_populates="officer"
    )
    feedback_entries: Mapped[List["Feedback"]] = relationship(
        "Feedback", back_populates="citizen"
    )
    notifications: Mapped[List["Notification"]] = relationship(
        "Notification",
        back_populates="user",
        cascade="all, delete-orphan",
    )
