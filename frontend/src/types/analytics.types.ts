export interface AnalyticsDateRange {
  start_date?: string;
  end_date?: string;
}

export interface DashboardOverviewResponse {
  total_complaints: number;
  new_complaints: number;
  pending_complaints: number;
  under_review_complaints: number;
  assigned_complaints: number;
  in_progress_complaints: number;
  reopened_complaints: number;
  resolved_complaints: number;
  closed_complaints: number;
  rejected_complaints: number;
  overdue_complaints: number;
  escalated_complaints: number;
  total_active_citizens: number;
  total_active_officers: number;
  total_active_admins: number;
  total_resolutions: number;
  average_feedback_rating: number | null;
}

export interface StatusCountItem {
  status: string;
  count: number;
  percentage: number;
}

export interface StatusAnalyticsResponse {
  total_complaints: number;
  items: StatusCountItem[];
}

export interface DepartmentAnalyticsItem {
  department_id: number;
  department_name: string;
  department_code: string;
  is_active?: boolean;
  total_complaints: number;
  pending_complaints?: number;
  in_progress_complaints?: number;
  resolved_complaints: number;
  overdue_complaints: number;
  escalated_complaints: number;
  resolution_rate: number | null;
}

export interface CategoryStatusBreakdown {
  submitted: number;
  under_review: number;
  assigned: number;
  in_progress: number;
  reopened: number;
  resolved: number;
  closed: number;
  rejected_by_officer: number;
}

export interface CategoryAnalyticsItem {
  category_id: number;
  category_name: string;
  is_active?: boolean;
  total_complaints: number;
  status_distribution?: CategoryStatusBreakdown;
  overdue_complaints: number;
  escalated_complaints?: number;
  resolution_rate: number | null;
}

export interface PriorityCountItem {
  priority: string;
  count: number;
  percentage?: number;
}

export interface PriorityAnalyticsResponse {
  total_complaints: number;
  final_priority_distribution: PriorityCountItem[];
  ai_suggested_total: number;
  ai_suggested_distribution: PriorityCountItem[];
  admin_overridden_count: number;
  override_percentage: number;
}

export interface SLAAnalyticsResponse {
  total_with_sla_deadline: number;
  resolved_within_sla: number;
  resolved_after_sla: number;
  sla_compliance_percentage: number | null;
  currently_overdue_complaints: number;
  escalated_complaints: number;
}

export interface EscalationAnalyticsResponse {
  total_complaints: number;
  total_escalated_complaints: number;
  currently_overdue_complaints: number;
  escalated_unresolved_complaints: number;
  escalated_resolved_complaints: number;
  escalation_percentage: number;
  by_department: Array<{
    department_id?: number | null;
    department_name: string;
    escalated_count: number;
  }>;
  by_priority: Array<{
    priority: string | null;
    escalated_count: number;
  }>;
}

export interface OfficerAnalyticsItem {
  officer_id: number;
  officer_name: string;
  department_id: number | null;
  department_name: string | null;
  is_active: boolean;
  currently_assigned_complaints: number;
  total_assigned_complaints: number;
  resolved_complaints: number;
  reopened_complaints: number;
  active_overdue_complaints: number;
  escalated_complaints: number;
  average_resolution_hours: number | null;
  resolution_rate: number | null;
}

export interface ResolutionAnalyticsResponse {
  total_resolutions: number;
  total_complaints_with_resolution: number;
  reopened_after_resolution_count: number;
  average_resolution_hours: number | null;
  by_department: Array<{
    department_id?: number | null;
    department_name: string;
    resolution_count: number;
  }>;
  by_officer?: Array<{
    officer_id: number;
    officer_name: string;
    resolution_count: number;
  }>;
  over_time: Array<{
    period: string;
    resolution_count: number;
  }>;
}

export interface FeedbackAnalyticsResponse {
  total_feedback: number;
  average_rating: number | null;
  positive_feedback_count: number;
  negative_feedback_count: number;
  rating_distribution: Array<{
    rating: number;
    count: number;
  }>;
  by_department?: Array<{
    department_id?: number | null;
    department_name: string;
    feedback_count: number;
    average_rating: number | null;
  }>;
  by_officer?: Array<{
    officer_id: number;
    officer_name: string;
    feedback_count: number;
    average_rating: number | null;
  }>;
  over_time?: Array<{
    period: string;
    feedback_count: number;
    average_rating: number | null;
  }>;
}

export interface ComplaintTrendPoint {
  period: string;
  submitted_count: number;
  resolved_count: number;
  reopened_count?: number;
}

export interface GeographicComplaintPoint {
  id?: number | string;
  complaint_id?: number | string;
  tracking_id?: string;
  reference_code?: string;
  title?: string;
  short_description?: string;
  created_at?: string;
  category_name?: string;
  department_name?: string;
  status: string;
  priority: string | null;
  latitude: number;
  longitude: number;
  is_demo?: boolean;
}

export interface GeographicComplaintResponse {
  total: number;
  skip: number;
  limit: number;
  precision: number | null;
  points: GeographicComplaintPoint[];
  clusters?: Array<{
    latitude: number;
    longitude: number;
    complaint_count: number;
  }>;
}

export interface HotspotCategoryCount {
  category_id: number;
  category_name: string;
  count: number;
}

export interface HotspotComplaintItem {
  complaint_id: number;
  tracking_id: string;
  category_id: number;
  category_name: string;
  status: string;
  latitude: number;
  longitude: number;
  short_description: string;
  created_at: string;
}

export interface HotspotClusterItem {
  hotspot_id: string;
  cluster_id: number;
  complaint_count: number;
  center_latitude: number;
  center_longitude: number;
  radius_km: number;
  category_distribution: HotspotCategoryCount[];
  complaint_ids: number[];
  complaints?: HotspotComplaintItem[];
  earliest_complaint_at: string;
  latest_complaint_at: string;
}

export interface HotspotAnalysisResponse {
  algorithm: string;
  distance_metric: string;
  eps_km: number;
  min_samples: number;
  start_date: string | null;
  end_date: string | null;
  category_id: number | null;
  status_filter: string | null;
  total_matching_complaints: number;
  total_valid_complaints: number;
  excluded_invalid_count: number;
  excluded_resolved_count?: number;
  eligible_statuses?: string[];
  excluded_statuses?: string[];
  truncated: boolean;
  cluster_count: number;
  clustered_complaint_count: number;
  noise_count: number;
  noise_complaint_ids: number[];
  noise_complaints?: HotspotComplaintItem[];
  cached: boolean;
  analyzed_at: string;
  hotspots: HotspotClusterItem[];
}

export interface AIModelOperationalStatus {
  model_key: string;
  display_name: string;
  integration_status: 'integrated' | 'not_integrated' | string;
  runtime_mode: string;
  model_configured: boolean;
  model_version?: string | null;
  total_recorded_runs: number;
  completed_runs: number;
  failed_runs: number;
  placeholder_runs: number;
  real_runs: number;
  average_confidence_score?: number | null;
  average_inference_ms?: number | null;
  notes: string;
}

export interface AIAnalyticsOverviewResponse {
  total_complaints: number;
  complaints_with_ai_suggested_category: number;
  complaints_with_ai_suggested_priority: number;
  total_ai_analysis_records: number;
  models: AIModelOperationalStatus[];
  notice: string;
}

export interface DuplicateAnalyticsResponse {
  total_matches: number;
  flagged_count: number;
  confirmed_duplicate_count: number;
  dismissed_count: number;
  uncertain_date_matches_count: number;
  placeholder_matches_count: number;
  real_matches_count: number;
  average_similarity_score?: number | null;
  total_detection_runs: number;
  completed_detection_runs: number;
  failed_detection_runs: number;
  date_conflicts_suppressed_count: number;
}
