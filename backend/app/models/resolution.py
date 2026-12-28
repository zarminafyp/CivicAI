"""SQLAlchemy ORM model for complaint resolution records."""

from datetime import datetime
from typing import TYPE_CHECKING, List

from sqlalchemy import DateTime, ForeignKey, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.complaint import Complaint
    from app.models.complaint_image import ComplaintImage
    from app.models.feedback import Feedback
    from app.models.user import User


class Resolution(Base):
    """Stores officer resolution summary, actions taken, and links to evidence images."""

    __tablename__ = "resolutions"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    officer_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    resolution_notes: Mapped[str] = mapped_column(Text, nullable=False)
    action_taken: Mapped[str] = mapped_column(Text, nullable=False)
    resolved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    complaint: Mapped["Complaint"] = relationship("Complaint", back_populates="resolutions")
    officer: Mapped["User"] = relationship("User", back_populates="resolutions")
    evidence_images: Mapped[List["ComplaintImage"]] = relationship(
        "ComplaintImage",
        back_populates="resolution",
        foreign_keys="ComplaintImage.resolution_id",
    )
    feedback_entries: Mapped[List["Feedback"]] = relationship(
        "Feedback",
        back_populates="resolution",
    )
