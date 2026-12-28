"""Pydantic response schemas for Admin Dashboard and Analytics endpoints."""

from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel

from app.models.enums import ComplaintStatus, PriorityLevel


class DashboardOverviewResponse(BaseModel):
    """Top-level KPI summary for the Admin dashboard."""

    total_complaints: int
    new_complaints: int
    pending_complaints: int
    under_review_complaints: int
    assigned_complaints: int
    in_progress_complaints: int
    reopened_complaints: int
    resolved_complaints: int
    closed_complaints: int
    rejected_complaints: int
    overdue_complaints: int
    escalated_complaints: int
    total_active_citizens: int
    total_active_officers: int
    total_active_admins: int
    total_resolutions: int
    average_feedback_rating: Optional[float] = None


class StatusCountItem(BaseModel):
    """Complaint count and percentage for a single lifecycle status."""

    status: ComplaintStatus
    count: int
    percentage: float


class StatusAnalyticsResponse(BaseModel):
    """Status-wise complaint breakdown."""

    total_complaints: int
    items: list[StatusCountItem]


class DepartmentAnalyticsItem(BaseModel):
    """Aggregated complaint metrics for a single department."""

    department_id: int
    department_name: str
    department_code: str
    is_active: bool
    total_complaints: int
    pending_complaints: int
    in_progress_complaints: int
    resolved_complaints: int
    overdue_complaints: int
    escalated_complaints: int
    resolution_rate: Optional[float] = None


class DepartmentAnalyticsResponse(BaseModel):
    """Department-wise analytics list."""

    items: list[DepartmentAnalyticsItem]


class CategoryStatusBreakdown(BaseModel):
    """Compact status counts per category."""

    submitted: int
    under_review: int
    assigned: int
    in_progress: int
    reopened: int
    resolved: int
    closed: int
    rejected_by_officer: int


class CategoryAnalyticsItem(BaseModel):
    """Aggregated complaint metrics for a single category."""

    category_id: int
    category_name: str
    is_active: bool
    total_complaints: int
    status_distribution: CategoryStatusBreakdown
    overdue_complaints: int
    escalated_complaints: int
    resolution_rate: Optional[float] = None


class CategoryAnalyticsResponse(BaseModel):
    """Category-wise analytics list."""

    items: list[CategoryAnalyticsItem]


class PriorityCountItem(BaseModel):
    """Complaint count and percentage for a priority level."""

    priority: PriorityLevel
    count: int
    percentage: float


class PriorityAnalyticsResponse(BaseModel):
    """Operational final priority distribution plus AI suggestion & override counts."""

    total_complaints: int
    final_priority_distribution: list[PriorityCountItem]
    ai_suggested_total: int
    ai_suggested_distribution: list[PriorityCountItem]
    admin_overridden_count: int
    override_percentage: float


class SLAAnalyticsResponse(BaseModel):
    """Historical SLA compliance separated from active overdue workload."""

    total_with_sla_deadline: int
    resolved_within_sla: int
    resolved_after_sla: int
    sla_compliance_percentage: Optional[float] = None
    currently_overdue_complaints: int
    escalated_complaints: int


class EscalationDepartmentItem(BaseModel):
    """Escalation count grouped by department."""

    department_id: Optional[int] = None
    department_name: str
    escalated_count: int


class EscalationPriorityItem(BaseModel):
    """Escalation count grouped by final priority."""

    priority: Optional[PriorityLevel] = None
    escalated_count: int


class EscalationAnalyticsResponse(BaseModel):
    """Historical and active escalation breakdown."""

    total_complaints: int
    total_escalated_complaints: int
    currently_overdue_complaints: int
    escalated_unresolved_complaints: int
    escalated_resolved_complaints: int
    escalation_percentage: float
    by_department: list[EscalationDepartmentItem]
    by_priority: list[EscalationPriorityItem]


class OfficerAnalyticsItem(BaseModel):
    """Workload and resolution metrics for a single Officer."""

    officer_id: int
    officer_name: str
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    is_active: bool
    currently_assigned_complaints: int
    total_assigned_complaints: int
    resolved_complaints: int
    reopened_complaints: int
    active_overdue_complaints: int
    escalated_complaints: int
    average_resolution_hours: Optional[float] = None
    resolution_rate: Optional[float] = None


class OfficerAnalyticsResponse(BaseModel):
    """Paginated Officer performance analytics."""

    items: list[OfficerAnalyticsItem]
    total: int
    skip: int
    limit: int


class ResolutionDepartmentItem(BaseModel):
    """Resolution counts grouped by department."""

    department_id: Optional[int] = None
    department_name: str
    resolution_count: int


class ResolutionOfficerItem(BaseModel):
    """Resolution counts grouped by officer."""

    officer_id: int
    officer_name: str
    resolution_count: int


class ResolutionTrendItem(BaseModel):
    """Daily resolution count."""

    period: str
    resolution_count: int


class ResolutionAnalyticsResponse(BaseModel):
    """Resolution cycle metrics across departments, officers, and time."""

    total_resolutions: int
    total_complaints_with_resolution: int
    reopened_after_resolution_count: int
    average_resolution_hours: Optional[float] = None
    by_department: list[ResolutionDepartmentItem]
    by_officer: list[ResolutionOfficerItem]
    over_time: list[ResolutionTrendItem]


class FeedbackRatingBucket(BaseModel):
    """Count for a single 1-5 rating value."""

    rating: int
    count: int


class FeedbackDepartmentItem(BaseModel):
    """Feedback metrics grouped by department."""

    department_id: Optional[int] = None
    department_name: str
    feedback_count: int
    average_rating: Optional[float] = None


class FeedbackOfficerItem(BaseModel):
    """Feedback metrics grouped by responsible officer."""

    officer_id: int
    officer_name: str
    feedback_count: int
    average_rating: Optional[float] = None


class FeedbackTrendItem(BaseModel):
    """Daily feedback submission count and average rating."""

    period: str
    feedback_count: int
    average_rating: Optional[float] = None


class FeedbackAnalyticsResponse(BaseModel):
    """Citizen feedback metrics and rating distribution."""

    total_feedback: int
    average_rating: Optional[float] = None
    positive_feedback_count: int
    negative_feedback_count: int
    rating_distribution: list[FeedbackRatingBucket]
    by_department: list[FeedbackDepartmentItem]
    by_officer: list[FeedbackOfficerItem]
    over_time: list[FeedbackTrendItem]


class ComplaintTrendPoint(BaseModel):
    """Time-bucketed complaint lifecycle counts."""

    period: str
    submitted_count: int
    resolved_count: int
    reopened_count: int


class ComplaintTrendResponse(BaseModel):
    """Chronological complaint trends."""

    interval: str
    items: list[ComplaintTrendPoint]


class GeographicComplaintPoint(BaseModel):
    """Privacy-safe GPS complaint point for Admin map visualization."""

    complaint_id: int
    latitude: float
    longitude: float
    status: ComplaintStatus
    priority: Optional[PriorityLevel] = None
    department_name: Optional[str] = None
    category_name: Optional[str] = None


class GeographicClusterBucket(BaseModel):
    """Grid-aggregated coordinate bucket (rounded to configured precision)."""

    latitude: float
    longitude: float
    complaint_count: int


class GeographicComplaintResponse(BaseModel):
    """Bounded geographic complaint dataset with optional grid aggregation."""

    total: int
    skip: int
    limit: int
    precision: Optional[int] = None
    points: list[GeographicComplaintPoint]
    clusters: list[GeographicClusterBucket] = []


class HotspotCategoryCount(BaseModel):
    """Category breakdown within a single geographic hotspot."""

    category_id: int
    category_name: str
    count: int
    percentage: float


class HotspotComplaintItem(BaseModel):
    """Privacy-safe complaint summary included inside a hotspot cluster or noise list."""

    complaint_id: int
    tracking_id: str
    category_id: int
    category_name: str
    status: ComplaintStatus
    latitude: float
    longitude: float
    short_description: str
    created_at: datetime


class HotspotClusterItem(BaseModel):
    """Privacy-safe DBSCAN spatial cluster of civic complaints."""

    hotspot_id: str
    cluster_id: int
    complaint_count: int
    center_latitude: float
    center_longitude: float
    radius_km: float
    category_distribution: list[HotspotCategoryCount]
    complaint_ids: list[int]
    complaints: list[HotspotComplaintItem] = []
    earliest_complaint_at: datetime
    latest_complaint_at: datetime


class HotspotAnalysisResponse(BaseModel):
    """Privacy-safe administrative DBSCAN geographic hotspot analysis report."""

    algorithm: str = "DBSCAN"
    distance_metric: str = "haversine"
    eps_km: float
    min_samples: int
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    category_id: Optional[int] = None
    status_filter: Optional[ComplaintStatus] = None
    total_matching_complaints: int
    total_valid_complaints: int
    excluded_invalid_count: int
    excluded_resolved_count: int = 0
    eligible_statuses: list[str] = []
    excluded_statuses: list[str] = []
    truncated: bool
    cluster_count: int
    clustered_complaint_count: int
    noise_count: int
    noise_complaint_ids: list[int]
    noise_complaints: list[HotspotComplaintItem] = []
    cached: bool = False
    analyzed_at: datetime
    hotspots: list[HotspotClusterItem]


class AIModelOperationalStatus(BaseModel):
    """Operational integration status and real DB inference counts for one AI capability."""

    model_key: str
    display_name: str
    integration_status: str  # "integrated" | "not_integrated"
    runtime_mode: str
    model_configured: bool
    model_version: Optional[str] = None
    total_recorded_runs: int = 0
    completed_runs: int = 0
    failed_runs: int = 0
    placeholder_runs: int = 0
    real_runs: int = 0
    average_confidence_score: Optional[float] = None
    average_inference_ms: Optional[float] = None
    notes: str


class AIAnalyticsOverviewResponse(BaseModel):
    """Verified operational AI telemetry across XLM-R, E5 v2.1, DBSCAN, XGBoost, and YOLO."""

    total_complaints: int
    complaints_with_ai_suggested_category: int
    complaints_with_ai_suggested_priority: int
    total_ai_analysis_records: int
    models: list[AIModelOperationalStatus]
    notice: str


class DuplicateAnalyticsResponse(BaseModel):
    """Real database aggregates across duplicate_matches and duplicate_detection AIAnalysis runs."""

    total_matches: int
    flagged_count: int
    confirmed_duplicate_count: int
    dismissed_count: int
    uncertain_date_matches_count: int
    placeholder_matches_count: int
    real_matches_count: int
    average_similarity_score: Optional[float] = None
    total_detection_runs: int
    completed_detection_runs: int
    failed_detection_runs: int
    date_conflicts_suppressed_count: int
