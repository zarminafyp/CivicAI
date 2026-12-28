"""SQLAlchemy ORM model for government departments."""

from datetime import datetime
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import Boolean, DateTime, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.assignment import ComplaintAssignment
    from app.models.category import Category
    from app.models.complaint import Complaint
    from app.models.user import User


class Department(Base):
    """Government department responsible for handling specific complaint categories."""

    __tablename__ = "departments"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    officers: Mapped[List["User"]] = relationship("User", back_populates="department")
    categories: Mapped[List["Category"]] = relationship(
        "Category", back_populates="default_department"
    )
    complaints: Mapped[List["Complaint"]] = relationship(
        "Complaint", back_populates="department"
    )
    assignments: Mapped[List["ComplaintAssignment"]] = relationship(
        "ComplaintAssignment", back_populates="department"
    )
