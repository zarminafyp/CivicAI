export type ComplaintStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'closed'
  | 'reopened'
  | 'rejected_by_officer';

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'critical';

export type DuplicateReviewStatus = 'flagged' | 'confirmed_duplicate' | 'dismissed';

export type ComplaintActionType =
  | 'created'
  | 'mapped_department'
  | 'assigned'
  | 'reassigned'
  | 'status_changed'
  | 'priority_accepted'
  | 'priority_overridden'
  | 'escalated'
  | 'resolved'
  | 'reopened';

export interface Department {
  id: number | string;
  name: string;
  code: string;
  description?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ComplaintCategory {
  id: number | string;
  name: string;
  slug: string;
  description?: string | null;
  default_department_id: number | string;
  default_department?: Department | null;
  default_sla_hours: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ComplaintImage {
  id: number | string;
  complaint_id: number | string;
  uploaded_by_id: number | string;
  image_purpose: 'complaint_evidence' | 'resolution_evidence';
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  created_at: string;
  download_url: string;
}

export interface ResolutionImage extends ComplaintImage {
  resolution_id: number | string;
}

export interface ResolutionRecord {
  id: number | string;
  complaint_id: number | string;
  officer_id: number | string;
  officer?: {
    id: number | string;
    full_name: string;
    email?: string;
    department_id?: number | string | null;
  } | null;
  resolution_notes: string;
  action_taken: string;
  resolved_at: string;
  created_at: string;
  updated_at: string;
  evidence_images?: ResolutionImage[];
}

export interface ComplaintImageUploadResponse {
  complaint_id: number | string;
  uploaded_count: number;
  total_images: number;
  images: ComplaintImage[];
}

export interface ResolutionImageUploadResponse {
  complaint_id: number | string;
  resolution_id: number | string;
  uploaded_count: number;
  total_resolution_images: number;
  images: ResolutionImage[];
}

export interface FeedbackRecord {
  id: number | string;
  complaint_id: number | string;
  resolution_id: number | string;
  citizen_id: number | string;
  rating: number;
  comments?: string | null;
  created_at: string;
}

export interface ComplaintHistoryEntry {
  id: number | string;
  complaint_id: number | string;
  actor_id?: number | string | null;
  action_type: ComplaintActionType;
  old_value?: string | null;
  new_value?: string | null;
  remarks?: string | null;
  created_at: string;
}

export interface ComplaintAssignmentRecord {
  id: number | string;
  complaint_id: number | string;
  department_id: number | string;
  department?: Department | null;
  officer_id?: number | string | null;
  officer?: {
    id: number | string;
    full_name: string;
    email?: string;
  } | null;
  assigned_by_id?: number | string | null;
  assignment_reason?: string | null;
  is_current: boolean;
  assigned_at: string;
}

export interface AITextProbabilityItem {
  label: string;
  probability: number;
}

export interface TopCategoryPrediction {
  label: string;
  probability: number;
  category_id?: number | null;
}

export interface LocationSuggestion {
  display_name: string;
  short_label: string;
  latitude: number;
  longitude: number;
  city?: string | null;
  district?: string | null;
  province?: string | null;
  category?: string | null;
  osm_type?: string | null;
}

export interface LocationSearchResponse {
  available: boolean;
  query: string;
  items: LocationSuggestion[];
  cached: boolean;
  message?: string | null;
}

export interface ReverseGeocodeResponse {
  available: boolean;
  latitude: number;
  longitude: number;
  display_name?: string | null;
  suggested_address?: string | null;
  city?: string | null;
  district?: string | null;
  province?: string | null;
  cached: boolean;
  message?: string | null;
}

export interface ComplaintClassifyPreviewRequest {
  title: string;
  description: string;
}

export interface ComplaintClassifyPreviewResponse {
  available: boolean;
  mode: 'real' | 'placeholder' | 'off' | string;
  is_placeholder: boolean;
  status: 'pending' | 'completed' | 'failed' | 'skipped';
  predicted_category?: string | null;
  predicted_category_id?: number | null;
  confidence_score?: number | null;
  above_threshold: boolean;
  confidence_threshold: number;
  top_predictions: TopCategoryPrediction[];
  model_name?: string | null;
  model_version?: string | null;
  inference_ms?: number | null;
  message?: string | null;
}

export interface AITextAnalysisSummary {
  id: number | string;
  task_type: 'text_classification' | string;
  model_name: string;
  model_version: string;
  is_placeholder: boolean;
  status: 'pending' | 'completed' | 'failed' | 'skipped';
  predicted_label?: string | null;
  confidence_score?: number | null;
  error_message?: string | null;
  analyzed_at?: string | null;
  created_at: string;
  mode: 'real' | 'placeholder' | string;
  threshold_applied?: number | null;
  above_threshold?: boolean | null;
  threshold_calibrated?: boolean | null;
  top_probabilities?: AITextProbabilityItem[] | null;
  inference_ms?: number | null;
}

export type DepartmentAssignmentStage =
  | 'registered'
  | 'analyzing'
  | 'identifying_department'
  | 'assigned'
  | 'human_review_required'
  | 'awaiting_officer';

export interface ShapFeatureContribution {
  feature: string;
  label: string;
  impact: number;
  direction: 'increases' | 'decreases';
}

export interface PriorityAssessmentDetail {
  level?: ComplaintPriority | null;
  reason?: string | null;
  related_area_complaints_count?: number | null;
  recurrence_radius_km?: number | null;
  assessed_at?: string | null;
  model_name?: string | null;
  model_version?: string | null;
  is_placeholder?: boolean;
  shap_contributions?: ShapFeatureContribution[] | null;
}

export type YoloSupportedClass = 'pothole' | 'garbage';

export interface YoloDetectionBox {
  id?: string | number;
  image_id: number | string;
  label: YoloSupportedClass;
  confidence: number;
  /** Normalized coordinates (0–1) relative to image dimensions */
  bbox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface YoloImageAnalysisResult {
  status: 'awaiting_model' | 'pending' | 'completed' | 'failed';
  model_name?: string | null;
  supported_classes?: YoloSupportedClass[];
  detections?: YoloDetectionBox[] | null;
  analyzed_at?: string | null;
  is_placeholder?: boolean;
  error_message?: string | null;
}

export interface Complaint {
  id: number | string;
  tracking_id: string;
  citizen_id: number | string;
  category_id: number | string;
  category?: { id: number | string; name: string; slug: string } | null;
  department_id?: number | string | null;
  department?: Department | null;
  department_assignment_status?: DepartmentAssignmentStage | null;
  department_assigned_at?: string | null;
  assigned_officer_id?: number | string | null;
  assigned_officer?: {
    id: number | string;
    full_name: string;
    email?: string;
    department_id?: number | string | null;
  } | null;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  address_text?: string | null;
  incident_date?: string | null;
  status: ComplaintStatus;
  ai_suggested_category_id?: number | string | null;
  final_priority?: ComplaintPriority | null;
  ai_suggested_priority?: ComplaintPriority | null;
  is_priority_overridden?: boolean;
  priority_override_reason?: string | null;
  related_area_complaints_count?: number | null;
  priority_assessment?: PriorityAssessmentDetail | null;
  image_analysis?: YoloImageAnalysisResult | null;
  due_at?: string | null;
  is_escalated: boolean;
  escalated_at?: string | null;
  is_overdue: boolean;
  images: ComplaintImage[];
  ai_text_analysis?: AITextAnalysisSummary | null;
  created_at: string;
  updated_at: string;
}

export interface DuplicateCandidateSummary {
  id: number | string;
  tracking_id: string;
  category_id: number | string;
  department_id?: number | string | null;
  title: string;
  description: string;
  status: ComplaintStatus;
  incident_date?: string | null;
  created_at: string;
}

export interface DuplicateDateAssessment {
  source_incident_date?: string | null;
  matched_incident_date?: string | null;
  date_diff_days?: number | null;
  date_safety_decision: string;
  requires_human_review: boolean;
  date_uncertain: boolean;
  within_conflict_window: boolean;
}

export interface DuplicateMatchRecord {
  id: number | string;
  complaint_id: number | string;
  matched_complaint_id: number | string;
  similarity_score: number;
  model_name: string;
  is_placeholder: boolean;
  review_status: DuplicateReviewStatus;
  reviewed_by_id?: number | string | null;
  reviewed_at?: string | null;
  created_at: string;
  matched_complaint?: DuplicateCandidateSummary | null;
  date_assessment?: DuplicateDateAssessment | null;
}

export interface DuplicateMatchListResponse {
  complaint_id: number | string;
  incident_date?: string | null;
  total: number;
  items: DuplicateMatchRecord[];
}

export interface CreateComplaintRequest {
  title: string;
  description: string;
  category_id: number;
  latitude: number;
  longitude: number;
  address_text?: string | null;
  incident_date?: string | null;
}

export interface UpdateComplaintStatusRequest {
  status: Exclude<ComplaintStatus, 'resolved'>;
  remarks?: string;
  expected_current_status?: ComplaintStatus;
}

export interface ResolveComplaintRequest {
  resolution_notes: string;
  action_taken: string;
}

export interface PriorityOverrideRequest {
  priority: ComplaintPriority;
  reason: string;
}

export interface SubmitFeedbackRequest {
  rating: number;
  comments?: string;
}

export interface ComplaintFilterParams {
  skip?: number;
  limit?: number;
  status?: ComplaintStatus | '';
  category_id?: number | string;
  department_id?: number | string;
  search?: string;
}

export interface AdminComplaintFilterParams extends ComplaintFilterParams {
  priority?: ComplaintPriority | '';
  is_escalated?: boolean;
  assigned_officer_id?: number | string;
  start_date?: string;
  end_date?: string;
}

export interface GlobalDuplicateQueueItem {
  id: number | string;
  complaint_id: number | string;
  complaint_tracking_id: string;
  complaint_title: string;
  complaint_status: ComplaintStatus;
  complaint_incident_date?: string | null;
  department_id?: number | string | null;
  category_id: number | string;
  matched_complaint_id: number | string;
  matched_complaint_tracking_id: string;
  matched_complaint_title: string;
  matched_complaint_status: ComplaintStatus;
  matched_complaint_incident_date?: string | null;
  similarity_score: number;
  model_name: string;
  is_placeholder: boolean;
  review_status: DuplicateReviewStatus;
  reviewed_by_id?: number | string | null;
  reviewed_at?: string | null;
  created_at: string;
  date_assessment: DuplicateDateAssessment;
}

export interface GlobalDuplicateFilterParams {
  review_status?: DuplicateReviewStatus | '';
  department_id?: number | string;
  category_id?: number | string;
  date_uncertain?: boolean;
  min_similarity?: number;
  skip?: number;
  limit?: number;
}

export interface AdminFeedbackItem {
  id: number | string;
  complaint_id: number | string;
  complaint_tracking_id?: string | null;
  complaint_title?: string | null;
  complaint_status?: ComplaintStatus | null;
  department_id?: number | string | null;
  department_name?: string | null;
  resolution_id: number | string;
  officer_id?: number | string | null;
  officer_name?: string | null;
  citizen_id: number | string;
  citizen_name?: string | null;
  rating: number;
  comments?: string | null;
  created_at: string;
}

export interface AdminFeedbackFilterParams {
  rating?: number;
  min_rating?: number;
  max_rating?: number;
  department_id?: number | string;
  officer_id?: number | string;
  start_date?: string;
  end_date?: string;
  skip?: number;
  limit?: number;
}

export interface AdminComplaintReportRow {
  tracking_id: string;
  title: string;
  category_name?: string | null;
  department_code?: string | null;
  department_name?: string | null;
  status: ComplaintStatus;
  final_priority?: ComplaintPriority | null;
  is_priority_overridden: boolean;
  is_escalated: boolean;
  incident_date?: string | null;
  due_at?: string | null;
  created_at: string;
  assigned_officer_name?: string | null;
}

export interface AdminComplaintReportResponse {
  generated_at: string;
  total_matching: number;
  exported_count: number;
  truncated: boolean;
  items: AdminComplaintReportRow[];
}
