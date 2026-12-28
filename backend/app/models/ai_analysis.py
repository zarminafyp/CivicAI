"""SQLAlchemy ORM model for AI analysis outputs per complaint."""

from datetime import datetime
from typing import TYPE_CHECKING, Any, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import AIAnalysisStatus, AITaskType

if TYPE_CHECKING:
    from app.models.complaint import Complaint


class AIAnalysis(Base):
    """Stores predictions, confidence scores, model info, and timestamps for AI tasks."""

    __tablename__ = "ai_analyses"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    task_type: Mapped[AITaskType] = mapped_column(
        SAEnum(AITaskType, native_enum=False, length=40),
        nullable=False,
        index=True,
    )
    model_name: Mapped[str] = mapped_column(String(120), nullable=False)
    model_version: Mapped[str] = mapped_column(String(50), nullable=False, default="0.1.0")
    is_placeholder: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    status: Mapped[AIAnalysisStatus] = mapped_column(
        SAEnum(AIAnalysisStatus, native_enum=False, length=20),
        nullable=False,
        default=AIAnalysisStatus.PENDING,
        index=True,
    )
    predicted_label: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    confidence_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    details: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    analyzed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    complaint: Mapped["Complaint"] = relationship("Complaint", back_populates="ai_analyses")
