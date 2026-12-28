"""SQLAlchemy ORM model for citizen feedback and ratings."""

from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.complaint import Complaint
    from app.models.resolution import Resolution
    from app.models.user import User


class Feedback(Base):
    """Stores citizen satisfaction ratings (1-5) and comments for resolved complaints."""

    __tablename__ = "feedback"
    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 5", name="ck_feedback_rating_range"),
        UniqueConstraint("resolution_id", name="uq_feedback_resolution_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    resolution_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("resolutions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    citizen_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comments: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    complaint: Mapped["Complaint"] = relationship("Complaint", back_populates="feedback_entries")
    resolution: Mapped[Optional["Resolution"]] = relationship(
        "Resolution", back_populates="feedback_entries"
    )
    citizen: Mapped["User"] = relationship("User", back_populates="feedback_entries")
