"""SQLAlchemy ORM model for potential duplicate complaint matches."""

from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import DuplicateReviewStatus

if TYPE_CHECKING:
    from app.models.complaint import Complaint
    from app.models.user import User


class DuplicateMatch(Base):
    """Stores semantic similarity matches flagged between complaints for officer review."""

    __tablename__ = "duplicate_matches"
    __table_args__ = (
        CheckConstraint(
            "complaint_id <> matched_complaint_id",
            name="ck_duplicate_matches_not_self",
        ),
        UniqueConstraint(
            "complaint_id",
            "matched_complaint_id",
            name="uq_duplicate_matches_pair",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    matched_complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    similarity_score: Mapped[float] = mapped_column(Float, nullable=False)
    model_name: Mapped[str] = mapped_column(String(120), nullable=False)
    is_placeholder: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    review_status: Mapped[DuplicateReviewStatus] = mapped_column(
        SAEnum(DuplicateReviewStatus, native_enum=False, length=30),
        nullable=False,
        default=DuplicateReviewStatus.FLAGGED,
        index=True,
    )
    reviewed_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    complaint: Mapped["Complaint"] = relationship(
        "Complaint",
        back_populates="duplicate_matches",
        foreign_keys=[complaint_id],
    )
    matched_complaint: Mapped["Complaint"] = relationship(
        "Complaint",
        foreign_keys=[matched_complaint_id],
    )
    reviewed_by: Mapped[Optional["User"]] = relationship("User")
