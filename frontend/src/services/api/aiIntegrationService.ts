import type {
  Complaint,
  DepartmentAssignmentStage,
  PriorityAssessmentDetail,
  YoloImageAnalysisResult,
} from '@/types';

export interface DepartmentRoutingSnapshot {
  stage: DepartmentAssignmentStage;
  requiresHumanReview: boolean;
  citizenCategoryLabel: string;
  aiPredictedCategoryLabel: string | null;
  assignedDepartmentName: string | null;
  assignedAt: string | null;
  steps: Array<{
    key: DepartmentAssignmentStage;
    label: string;
    completed: boolean;
    active: boolean;
  }>;
}

/**
 * Integration adapter deriving department routing state strictly from real backend fields.
 * Never fabricates completed stages before the FastAPI backend confirms them.
 */
export function resolveDepartmentRoutingSnapshot(
  complaint: Complaint,
): DepartmentRoutingSnapshot {
  const ai = complaint.ai_text_analysis;
  const aiCompleted = Boolean(ai && ai.status === 'completed' && ai.is_placeholder === false);
  const lowConfidence =
    Boolean(aiCompleted && ai?.above_threshold === false) ||
    complaint.department_assignment_status === 'human_review_required';
  const hasDepartment = Boolean(complaint.department?.name || complaint.department_id);
  const hasOfficer = Boolean(complaint.assigned_officer_id || complaint.assigned_officer?.full_name);

  let stage: DepartmentAssignmentStage = 'registered';
  if (hasOfficer) {
    stage = 'awaiting_officer';
  } else if (hasDepartment) {
    stage = 'assigned';
  } else if (lowConfidence) {
    stage = 'human_review_required';
  } else if (aiCompleted) {
    stage = 'identifying_department';
  } else if (ai?.status === 'pending') {
    stage = 'analyzing';
  }

  const stageOrder: DepartmentAssignmentStage[] = [
    'registered',
    'analyzing',
    'identifying_department',
    'assigned',
    'awaiting_officer',
  ];
  const currentIdx =
    stage === 'human_review_required' ? 2 : stageOrder.indexOf(stage);

  const steps = [
    { key: 'registered' as const, label: 'Complaint Registered' },
    { key: 'analyzing' as const, label: 'Analysing Complaint' },
    { key: 'identifying_department' as const, label: 'Identifying Responsible Department' },
    { key: 'assigned' as const, label: 'Department Assigned' },
    { key: 'awaiting_officer' as const, label: 'Awaiting Officer Action' },
  ].map((step, idx) => ({
    ...step,
    completed:
      idx === 0 ||
      (idx === 1 && (aiCompleted || hasDepartment || hasOfficer)) ||
      (idx === 2 && (aiCompleted || hasDepartment || hasOfficer) && !lowConfidence) ||
      (idx === 3 && hasDepartment) ||
      (idx === 4 && hasOfficer),
    active: idx === currentIdx,
  }));

  return {
    stage,
    requiresHumanReview: lowConfidence && !hasDepartment,
    citizenCategoryLabel: complaint.category?.name ?? `Category #${complaint.category_id}`,
    aiPredictedCategoryLabel: aiCompleted ? (ai?.predicted_label ?? null) : null,
    assignedDepartmentName: complaint.department?.name ?? null,
    assignedAt: complaint.department_assigned_at ?? null,
    steps,
  };
}

/**
 * Integration adapter for future XGBoost priority prediction, geographical recurrence,
 * and SHAP explanations. Returns only backend-supplied data.
 */
export function resolvePriorityAssessment(complaint: Complaint): PriorityAssessmentDetail {
  const backendDetail = complaint.priority_assessment;
  const relatedCount =
    backendDetail?.related_area_complaints_count ??
    complaint.related_area_complaints_count ??
    null;

  return {
    level: backendDetail?.level ?? complaint.final_priority ?? complaint.ai_suggested_priority ?? null,
    reason:
      backendDetail?.reason ??
      (complaint.is_priority_overridden && complaint.priority_override_reason
        ? complaint.priority_override_reason
        : null),
    related_area_complaints_count: relatedCount,
    recurrence_radius_km: backendDetail?.recurrence_radius_km ?? null,
    assessed_at: backendDetail?.assessed_at ?? null,
    model_name: backendDetail?.model_name ?? null,
    model_version: backendDetail?.model_version ?? null,
    is_placeholder: backendDetail?.is_placeholder ?? !complaint.ai_suggested_priority,
    shap_contributions: backendDetail?.shap_contributions ?? null,
  };
}

/**
 * Integration adapter for future YOLO image detection (initially potholes & garbage).
 * Never generates synthetic detections or confidence scores.
 */
export function resolveYoloImageAnalysis(complaint: Complaint): YoloImageAnalysisResult {
  if (complaint.image_analysis) {
    return complaint.image_analysis;
  }
  return {
    status: 'awaiting_model',
    model_name: null,
    supported_classes: ['pothole', 'garbage'],
    detections: null,
    analyzed_at: null,
    is_placeholder: true,
  };
}

export const AI_MODEL_INTEGRATION_CONTRACTS = {
  departmentRouting: {
    description:
      'Maps complaint text & category classification to municipal departments before admin officer assignment; flags low-confidence outputs for human review.',
    expectedFields: [
      'department_assignment_status',
      'department_assigned_at',
      'department',
      'ai_text_analysis',
    ],
  },
  xgboostPriority: {
    description:
      'Predicts Low / Medium / High / Critical priority from severity features + non-merged nearby recurring area complaint counts, with future SHAP explanations.',
    expectedFields: [
      'ai_suggested_priority',
      'related_area_complaints_count',
      'priority_assessment.reason',
      'priority_assessment.shap_contributions',
    ],
  },
  yoloVision: {
    description:
      'Initial training scope: Pothole & Garbage detection with normalized bounding boxes and per-image confidence scores.',
    supportedClasses: ['pothole', 'garbage'] as const,
    expectedFields: [
      'image_analysis.status',
      'image_analysis.detections[].bbox',
      'image_analysis.detections[].label',
      'image_analysis.detections[].confidence',
    ],
  },
} as const;
