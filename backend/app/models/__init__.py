"""SQLAlchemy ORM models registry for Alembic discovery and application imports."""

from app.models.ai_analysis import AIAnalysis
from app.models.assignment import ComplaintAssignment
from app.models.category import Category
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.complaint_image import ComplaintImage
from app.models.department import Department
from app.models.duplicate_match import DuplicateMatch
from app.models.feedback import Feedback
from app.models.notification import Notification
from app.models.resolution import Resolution
from app.models.user import User

__all__ = [
    "User",
    "Department",
    "Category",
    "Complaint",
    "ComplaintImage",
    "AIAnalysis",
    "DuplicateMatch",
    "ComplaintAssignment",
    "ComplaintHistory",
    "Resolution",
    "Feedback",
    "Notification",
]
