"""SQLAlchemy ORM model for configurable complaint categories."""

from datetime import datetime
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.complaint import Complaint
    from app.models.department import Department


class Category(Base):
    """Configurable complaint category mapped to a default department and SLA window."""

    __tablename__ = "categories"
    __table_args__ = (
        CheckConstraint("default_sla_hours > 0", name="ck_categories_positive_sla"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    default_department_id: Mapped[int] = mapped_column(
        ForeignKey("departments.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    default_sla_hours: Mapped[int] = mapped_column(
        Integer, nullable=False, default=72, server_default="72"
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

    default_department: Mapped["Department"] = relationship(
        "Department", back_populates="categories"
    )
    complaints: Mapped[List["Complaint"]] = relationship(
        "Complaint",
        back_populates="category",
        foreign_keys="Complaint.category_id",
    )
