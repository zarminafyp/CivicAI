"""SQLAlchemy ORM model for complaint and resolution image attachments."""

from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import DateTime, Enum as SAEnum, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import ImagePurpose

if TYPE_CHECKING:
    from app.models.complaint import Complaint
    from app.models.resolution import Resolution
    from app.models.user import User


class ComplaintImage(Base):
    """Stores metadata for uploaded complaint evidence and resolution evidence images."""

    __tablename__ = "complaint_images"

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
    uploaded_by_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    image_purpose: Mapped[ImagePurpose] = mapped_column(
        SAEnum(ImagePurpose, native_enum=False, length=30),
        nullable=False,
        default=ImagePurpose.COMPLAINT_EVIDENCE,
    )
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    content_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    complaint: Mapped["Complaint"] = relationship("Complaint", back_populates="images")
    resolution: Mapped[Optional["Resolution"]] = relationship(
        "Resolution",
        back_populates="evidence_images",
        foreign_keys=[resolution_id],
    )
    uploaded_by: Mapped["User"] = relationship("User")
