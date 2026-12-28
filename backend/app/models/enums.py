"""Shared domain enumerations used by SQLAlchemy models and schemas."""

from enum import StrEnum


class UserRole(StrEnum):
    """Supported user roles in the system."""

    CITIZEN = "citizen"
    OFFICER = "officer"
    ADMIN = "admin"


class ComplaintStatus(StrEnum):
    """Lifecycle states of a citizen complaint."""

    SUBMITTED = "submitted"
    UNDER_REVIEW = "under_review"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    CLOSED = "closed"
    REOPENED = "reopened"
    REJECTED_BY_OFFICER = "rejected_by_officer"


class PriorityLevel(StrEnum):
    """Complaint priority levels."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class ImagePurpose(StrEnum):
    """Purpose of an uploaded image attachment."""

    COMPLAINT_EVIDENCE = "complaint_evidence"
    RESOLUTION_EVIDENCE = "resolution_evidence"


class AITaskType(StrEnum):
    """AI analysis task types recorded per complaint."""

    TEXT_CLASSIFICATION = "text_classification"
    DUPLICATE_DETECTION = "duplicate_detection"
    IMAGE_DETECTION = "image_detection"
    PRIORITY_PREDICTION = "priority_prediction"


class AIAnalysisStatus(StrEnum):
    """Execution status of an AI analysis record."""

    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"
    SKIPPED = "skipped"


class DuplicateReviewStatus(StrEnum):
    """Officer review state for a flagged duplicate match."""

    FLAGGED = "flagged"
    CONFIRMED_DUPLICATE = "confirmed_duplicate"
    DISMISSED = "dismissed"


class ComplaintActionType(StrEnum):
    """Audit event types recorded in complaint_history."""

    CREATED = "created"
    MAPPED_DEPARTMENT = "mapped_department"
    ASSIGNED = "assigned"
    REASSIGNED = "reassigned"
    STATUS_CHANGED = "status_changed"
    PRIORITY_ACCEPTED = "priority_accepted"
    PRIORITY_OVERRIDDEN = "priority_overridden"
    ESCALATED = "escalated"
    RESOLVED = "resolved"
    REOPENED = "reopened"
