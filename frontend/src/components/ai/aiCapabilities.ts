import type { PlannedAICapability } from '@/types';

export const PLANNED_AI_CAPABILITIES: PlannedAICapability[] = [
  {
    id: 'xlmr-classification',
    technology: 'XLM-RoBERTa',
    title: 'Multilingual Complaint Classification',
    purpose:
      'Analyses English, Urdu, and Roman Urdu complaint narratives upon submission and suggests the matching municipal category without overriding citizen control.',
    status: 'integrated',
    modelIdentifier: 'xlm-roberta-base-scms',
    details: 'Executes post-commit in POST /api/v1/complaints with confidence threshold 0.60.',
  },
  {
    id: 'e5-duplicate',
    technology: 'E5 v2.1',
    title: 'Semantic Duplicate Detection & Date Safety',
    purpose:
      'Detects semantically similar complaints across English, Urdu, and Roman Urdu while suppressing false duplicates across conflicting incident dates.',
    status: 'integrated',
    modelIdentifier: 'civic-dup-e5-qp_swapped-cosentloss-v2.1',
    details: 'Flags candidate duplicates for human Officer/Admin review without auto-merging.',
  },
  {
    id: 'dbscan-hotspots',
    technology: 'DBSCAN',
    title: 'Geographic Hotspot Clustering',
    purpose:
      'Applies haversine spatial clustering over verified complaint coordinates to highlight recurring infrastructure density clusters for municipal planners.',
    status: 'integrated',
    modelIdentifier: 'GET /admin/analytics/hotspots',
    details: 'Privacy-safe coordinate clustering excluding citizen PII and invalid (0,0) coordinates.',
  },
  {
    id: 'xgboost-priority',
    technology: 'XGBoost',
    title: 'Priority & Area Recurrence Prediction',
    purpose:
      'Designed to predict Low, Medium, High, and Critical priority using issue severity features, recurring local reports, and future SHAP explanations once trained.',
    status: 'pending_verification',
    modelIdentifier: 'Awaiting Model Training & Integration',
    details:
      'Non-merging area recurrence counts and SHAP explanation containers are prepared; Admin priority override remains active.',
  },
  {
    id: 'yolo-vision',
    technology: 'YOLO',
    title: 'Pothole & Garbage Image Detection',
    purpose:
      'Focused initially on detecting potholes and garbage accumulation from uploaded citizen photos with bounding boxes and confidence scores once fine-tuned.',
    status: 'pending_verification',
    modelIdentifier: 'Awaiting Model Training & Integration',
    details:
      'Initial scope: potholes and garbage only. Protected photo uploads and bounding-box viewer operate independently.',
  },
];
