import categoryInfraImg from '@/assets/images/category-infrastructure.jpg';
import civicDemoPoster from '@/assets/images/civic-demo-poster.jpg';
import civicIntroImg from '@/assets/images/civic-intro.jpg';
import heroCityImg from '@/assets/images/hero-city.jpg';
import type {
  AITextAnalysisSummary,
  CategoryAnalyticsItem,
  ComplaintHistoryEntry,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintTrendPoint,
  DepartmentAnalyticsItem,
  DuplicateMatchRecord,
  GeographicComplaintPoint,
  HotspotClusterItem,
  PriorityCountItem,
} from '@/types';

export interface PreviewComplaintItem {
  id: number;
  tracking_id: string;
  citizen_name: string;
  title: string;
  description: string;
  category_id: number;
  category_name: string;
  department_name: string;
  department_code: string;
  assigned_officer_name: string | null;
  address_text: string;
  latitude: number;
  longitude: number;
  incident_date: string | null;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  is_overdue: boolean;
  is_escalated: boolean;
  created_at: string;
  ai_text_analysis: AITextAnalysisSummary;
  demo_photos: Array<{ url: string; caption: string }>;
  resolution_preview?: {
    action_taken: string;
    resolution_notes: string;
    resolved_at: string;
    proof_image: string;
  };
  history: ComplaintHistoryEntry[];
}

export const PREVIEW_COMPLAINTS: PreviewComplaintItem[] = [
  {
    id: 101,
    tracking_id: 'SCMS-2026-8F4A21C9',
    citizen_name: 'Ayesha Siddiqui (Demo)',
    title: 'Sewer manhole overflowing outside Madina Medical Store',
    description:
      'Main sewerage line near Link Road has been overflowing since morning, flooding pedestrian access and affecting nearby clinic entrances.',
    category_id: 4,
    category_name: 'Sewerage',
    department_name: 'Sewerage & Sanitation Department',
    department_code: 'SAN',
    assigned_officer_name: 'Engr. Tariq Mahmood',
    address_text: 'Link Road, Sector G-9 Markaz',
    latitude: 33.6844,
    longitude: 73.0479,
    incident_date: '2026-12-18',
    status: 'in_progress',
    priority: 'high',
    is_overdue: false,
    is_escalated: false,
    created_at: '2026-12-18T09:15:00Z',
    ai_text_analysis: {
      id: 401,
      task_type: 'text_classification',
      model_name: 'xlm-roberta-base-scms',
      model_version: 'exp03_lr3e5_s42',
      is_placeholder: false,
      status: 'completed',
      predicted_label: 'Sewerage',
      confidence_score: 0.964,
      error_message: null,
      analyzed_at: '2026-12-18T09:15:01Z',
      created_at: '2026-12-18T09:15:01Z',
      mode: 'real',
      threshold_applied: 0.6,
      above_threshold: true,
      threshold_calibrated: false,
      top_probabilities: [
        { label: 'Sewerage', probability: 0.964 },
        { label: 'Water', probability: 0.022 },
        { label: 'Garbage', probability: 0.009 },
      ],
      inference_ms: 138.4,
    },
    demo_photos: [
      { url: categoryInfraImg, caption: 'Street drainage congestion photo (Demo)' },
      { url: civicIntroImg, caption: 'Sidewalk impact zone (Demo)' },
    ],
    history: [
      {
        id: 1,
        complaint_id: 101,
        action_type: 'created',
        new_value: 'submitted',
        remarks: 'Citizen submitted complaint with 2 evidence photos.',
        created_at: '2026-12-18T09:15:00Z',
      },
      {
        id: 2,
        complaint_id: 101,
        action_type: 'assigned',
        old_value: 'under_review',
        new_value: 'assigned',
        remarks: 'Routed to Engr. Tariq Mahmood (SAN).',
        created_at: '2026-12-18T11:30:00Z',
      },
      {
        id: 3,
        complaint_id: 101,
        action_type: 'status_changed',
        old_value: 'assigned',
        new_value: 'in_progress',
        remarks: 'Jetting truck dispatched for manhole clearance.',
        created_at: '2026-12-19T08:40:00Z',
      },
    ],
  },
  {
    id: 102,
    tracking_id: 'SCMS-2026-3C91E0B2',
    citizen_name: 'Bilal Ahmed (Demo)',
    title: 'Deep arterial pothole damaging morning commuter lane',
    description:
      'Gali no 4 intersection k paas sarak bohat tooti hui hai aur baarish ka paani khara hai.',
    category_id: 1,
    category_name: 'Roads',
    department_name: 'Roads & Infrastructure Department',
    department_code: 'PWD',
    assigned_officer_name: 'Engr. Kamran Qureshi',
    address_text: 'Margalla Avenue Service Lane, Sector F-10',
    latitude: 33.6942,
    longitude: 73.0124,
    incident_date: '2026-12-17',
    status: 'under_review',
    priority: 'medium',
    is_overdue: true,
    is_escalated: true,
    created_at: '2026-12-17T14:22:00Z',
    ai_text_analysis: {
      id: 402,
      task_type: 'text_classification',
      model_name: 'xlm-roberta-base-scms',
      model_version: 'exp03_lr3e5_s42',
      is_placeholder: false,
      status: 'completed',
      predicted_label: 'Roads',
      confidence_score: 0.918,
      error_message: null,
      analyzed_at: '2026-12-17T14:22:01Z',
      created_at: '2026-12-17T14:22:01Z',
      mode: 'real',
      threshold_applied: 0.6,
      above_threshold: true,
      threshold_calibrated: false,
      top_probabilities: [
        { label: 'Roads', probability: 0.918 },
        { label: 'Sewerage', probability: 0.048 },
        { label: 'Public Safety', probability: 0.021 },
      ],
      inference_ms: 146.2,
    },
    demo_photos: [{ url: heroCityImg, caption: 'Damaged carriageway section (Demo)' }],
    history: [
      {
        id: 4,
        complaint_id: 102,
        action_type: 'created',
        new_value: 'submitted',
        remarks: 'Roman Urdu narrative classified by XLM-RoBERTa.',
        created_at: '2026-12-17T14:22:00Z',
      },
      {
        id: 5,
        complaint_id: 102,
        action_type: 'escalated',
        old_value: 'under_review',
        new_value: 'under_review',
        remarks: 'SLA threshold crossed; marked for Admin escalation review.',
        created_at: '2026-12-19T14:25:00Z',
      },
    ],
  },
  {
    id: 103,
    tracking_id: 'SCMS-2026-7D14A5F1',
    citizen_name: 'Sana Farooq (Demo)',
    title: 'Streetlight feeder outage along school pedestrian crossing',
    description:
      'Six consecutive LED poles remain dark after 6 PM near Government Girls High School gate.',
    category_id: 5,
    category_name: 'Streetlights',
    department_name: 'Municipal Lighting & Electrical',
    department_code: 'LIT',
    assigned_officer_name: 'Engr. Nadia Raza',
    address_text: 'Street 12, Sector I-8/2',
    latitude: 33.6681,
    longitude: 73.0745,
    incident_date: '2026-12-14',
    status: 'resolved',
    priority: 'medium',
    is_overdue: false,
    is_escalated: false,
    created_at: '2026-12-14T18:05:00Z',
    ai_text_analysis: {
      id: 403,
      task_type: 'text_classification',
      model_name: 'xlm-roberta-base-scms',
      model_version: 'exp03_lr3e5_s42',
      is_placeholder: false,
      status: 'completed',
      predicted_label: 'Streetlights',
      confidence_score: 0.941,
      error_message: null,
      analyzed_at: '2026-12-14T18:05:01Z',
      created_at: '2026-12-14T18:05:01Z',
      mode: 'real',
      threshold_applied: 0.6,
      above_threshold: true,
      threshold_calibrated: false,
      top_probabilities: [
        { label: 'Streetlights', probability: 0.941 },
        { label: 'Electricity', probability: 0.044 },
        { label: 'Public Safety', probability: 0.011 },
      ],
      inference_ms: 132.0,
    },
    demo_photos: [{ url: civicDemoPoster, caption: 'Night corridor lighting check (Demo)' }],
    resolution_preview: {
      action_taken: 'Replaced faulty contactor relay and 2 LED driver ballasts.',
      resolution_notes:
        'Full corridor illumination restored and verified during evening inspection cycle.',
      resolved_at: '2026-12-15T20:10:00Z',
      proof_image: heroCityImg,
    },
    history: [
      {
        id: 6,
        complaint_id: 103,
        action_type: 'created',
        new_value: 'submitted',
        remarks: 'Complaint logged.',
        created_at: '2026-12-14T18:05:00Z',
      },
      {
        id: 7,
        complaint_id: 103,
        action_type: 'in_progress' as never,
        old_value: 'assigned',
        new_value: 'in_progress',
        remarks: 'Electrical team testing underground timer relay.',
        created_at: '2026-12-15T11:00:00Z',
      },
      {
        id: 8,
        complaint_id: 103,
        action_type: 'resolved',
        old_value: 'in_progress',
        new_value: 'resolved',
        remarks: 'Formal resolution submitted with proof.',
        created_at: '2026-12-15T20:10:00Z',
      },
    ],
  },
  {
    id: 104,
    tracking_id: 'SCMS-2026-5A09D8C4',
    citizen_name: 'Hamza Tariq (Demo)',
    title: 'Clean water pipeline joint leakage flooding market frontage',
    description:
      'Pressurized water distribution valve is leaking continuously beside Block C commercial square.',
    category_id: 3,
    category_name: 'Water',
    department_name: 'Water Supply Department',
    department_code: 'WAT',
    assigned_officer_name: 'Engr. Tariq Mahmood',
    address_text: 'Commercial Square Block C, Sector G-11',
    latitude: 33.6695,
    longitude: 72.9988,
    incident_date: '2026-12-19',
    status: 'submitted',
    priority: 'high',
    is_overdue: false,
    is_escalated: false,
    created_at: '2026-12-19T12:40:00Z',
    ai_text_analysis: {
      id: 404,
      task_type: 'text_classification',
      model_name: 'xlm-roberta-base-scms',
      model_version: 'exp03_lr3e5_s42',
      is_placeholder: false,
      status: 'completed',
      predicted_label: 'Water',
      confidence_score: 0.952,
      error_message: null,
      analyzed_at: '2026-12-19T12:40:01Z',
      created_at: '2026-12-19T12:40:01Z',
      mode: 'real',
      threshold_applied: 0.6,
      above_threshold: true,
      threshold_calibrated: false,
      top_probabilities: [
        { label: 'Water', probability: 0.952 },
        { label: 'Sewerage', probability: 0.031 },
        { label: 'Roads', probability: 0.011 },
      ],
      inference_ms: 140.1,
    },
    demo_photos: [{ url: civicIntroImg, caption: 'Main valve leakage photo (Demo)' }],
    history: [
      {
        id: 9,
        complaint_id: 104,
        action_type: 'created',
        new_value: 'submitted',
        remarks: 'Awaiting officer intake.',
        created_at: '2026-12-19T12:40:00Z',
      },
    ],
  },
];

export const PREVIEW_DUPLICATES: DuplicateMatchRecord[] = [
  {
    id: 901,
    complaint_id: 101,
    matched_complaint_id: 98,
    similarity_score: 0.884,
    model_name: 'civic-dup-e5-qp_swapped-cosentloss-v2.1',
    is_placeholder: false,
    review_status: 'flagged',
    reviewed_by_id: null,
    reviewed_at: null,
    created_at: '2026-12-18T09:16:00Z',
    matched_complaint: {
      id: 98,
      tracking_id: 'SCMS-2026-4E21B7A0',
      category_id: 4,
      department_id: 4,
      title: 'مدینہ میڈیکل سٹور کے باہر سیوریج کا پانی جمع ہے',
      description: 'لنک روڈ پر مین ہول بند ہونے کی وجہ سے سڑک پر گندا پانی کھڑا ہے۔',
      status: 'under_review',
      incident_date: null,
      created_at: '2026-12-18T07:50:00Z',
    },
    date_assessment: {
      source_incident_date: '2026-12-18',
      matched_incident_date: null,
      date_diff_days: null,
      date_safety_decision: 'uncertain_missing_incident_date_requires_human_review',
      requires_human_review: true,
      date_uncertain: true,
      within_conflict_window: true,
    },
  },
  {
    id: 902,
    complaint_id: 102,
    matched_complaint_id: 95,
    similarity_score: 0.742,
    model_name: 'civic-dup-e5-qp_swapped-cosentloss-v2.1',
    is_placeholder: false,
    review_status: 'dismissed',
    reviewed_by_id: 5,
    reviewed_at: '2026-12-18T10:15:00Z',
    created_at: '2026-12-17T14:23:00Z',
    matched_complaint: {
      id: 95,
      tracking_id: 'SCMS-2026-1B88C9D3',
      category_id: 1,
      department_id: 1,
      title: 'Damaged road patch near F-10 roundabout',
      description: 'Asphalt surface broken after utility trench excavation.',
      status: 'resolved',
      incident_date: '2026-12-03',
      created_at: '2026-12-03T11:20:00Z',
    },
    date_assessment: {
      source_incident_date: '2026-12-17',
      matched_incident_date: '2026-12-03',
      date_diff_days: 14,
      date_safety_decision: 'distinct_incident_dates_suppressed',
      requires_human_review: false,
      date_uncertain: false,
      within_conflict_window: false,
    },
  },
];

export const PREVIEW_TRENDS: ComplaintTrendPoint[] = [
  { period: 'Dec 14', submitted_count: 18, resolved_count: 14, reopened_count: 1 },
  { period: 'Dec 15', submitted_count: 24, resolved_count: 19, reopened_count: 0 },
  { period: 'Dec 16', submitted_count: 21, resolved_count: 22, reopened_count: 1 },
  { period: 'Dec 17', submitted_count: 29, resolved_count: 25, reopened_count: 2 },
  { period: 'Dec 18', submitted_count: 34, resolved_count: 27, reopened_count: 1 },
  { period: 'Dec 19', submitted_count: 26, resolved_count: 24, reopened_count: 0 },
];

export const PREVIEW_CATEGORY_ANALYTICS: CategoryAnalyticsItem[] = [
  {
    category_id: 1,
    category_name: 'Roads',
    is_active: true,
    total_complaints: 410,
    status_distribution: { submitted: 22, under_review: 18, assigned: 24, in_progress: 20, reopened: 4, resolved: 322, closed: 0, rejected_by_officer: 0 },
    overdue_complaints: 21,
    escalated_complaints: 6,
    resolution_rate: 78.5,
  },
  {
    category_id: 2,
    category_name: 'Garbage',
    is_active: true,
    total_complaints: 328,
    status_distribution: { submitted: 12, under_review: 10, assigned: 14, in_progress: 9, reopened: 2, resolved: 281, closed: 0, rejected_by_officer: 0 },
    overdue_complaints: 12,
    escalated_complaints: 3,
    resolution_rate: 85.7,
  },
  {
    category_id: 3,
    category_name: 'Water',
    is_active: true,
    total_complaints: 244,
    status_distribution: { submitted: 14, under_review: 11, assigned: 13, in_progress: 9, reopened: 1, resolved: 196, closed: 0, rejected_by_officer: 0 },
    overdue_complaints: 9,
    escalated_complaints: 4,
    resolution_rate: 80.3,
  },
  {
    category_id: 4,
    category_name: 'Sewerage',
    is_active: true,
    total_complaints: 218,
    status_distribution: { submitted: 15, under_review: 12, assigned: 15, in_progress: 11, reopened: 3, resolved: 162, closed: 0, rejected_by_officer: 0 },
    overdue_complaints: 18,
    escalated_complaints: 7,
    resolution_rate: 74.3,
  },
  {
    category_id: 5,
    category_name: 'Streetlights',
    is_active: true,
    total_complaints: 142,
    status_distribution: { submitted: 6, under_review: 4, assigned: 6, in_progress: 5, reopened: 0, resolved: 121, closed: 0, rejected_by_officer: 0 },
    overdue_complaints: 5,
    escalated_complaints: 1,
    resolution_rate: 85.2,
  },
  {
    category_id: 6,
    category_name: 'Electricity',
    is_active: true,
    total_complaints: 118,
    status_distribution: { submitted: 8, under_review: 5, assigned: 6, in_progress: 5, reopened: 0, resolved: 94, closed: 0, rejected_by_officer: 0 },
    overdue_complaints: 7,
    escalated_complaints: 1,
    resolution_rate: 79.7,
  },
];

export const PREVIEW_DEPARTMENTS_ANALYTICS: DepartmentAnalyticsItem[] = [
  { department_id: 1, department_name: 'Roads & Infrastructure', department_code: 'PWD', is_active: true, total_complaints: 410, pending_complaints: 40, in_progress_complaints: 48, resolved_complaints: 322, overdue_complaints: 21, escalated_complaints: 6, resolution_rate: 78.5 },
  { department_id: 2, department_name: 'Solid Waste Management', department_code: 'SWM', is_active: true, total_complaints: 328, pending_complaints: 22, in_progress_complaints: 25, resolved_complaints: 281, overdue_complaints: 12, escalated_complaints: 3, resolution_rate: 85.7 },
  { department_id: 3, department_name: 'Water Supply Department', department_code: 'WAT', is_active: true, total_complaints: 244, pending_complaints: 25, in_progress_complaints: 23, resolved_complaints: 196, overdue_complaints: 9, escalated_complaints: 4, resolution_rate: 80.3 },
  { department_id: 4, department_name: 'Sewerage & Sanitation', department_code: 'SAN', is_active: true, total_complaints: 218, pending_complaints: 27, in_progress_complaints: 29, resolved_complaints: 162, overdue_complaints: 18, escalated_complaints: 7, resolution_rate: 74.3 },
  { department_id: 5, department_name: 'Lighting & Electrical', department_code: 'LIT', is_active: true, total_complaints: 260, pending_complaints: 23, in_progress_complaints: 22, resolved_complaints: 215, overdue_complaints: 12, escalated_complaints: 2, resolution_rate: 82.7 },
];

export const PREVIEW_PRIORITY_COUNTS: PriorityCountItem[] = [
  { priority: 'low', count: 290 },
  { priority: 'medium', count: 785 },
  { priority: 'high', count: 312 },
  { priority: 'critical', count: 73 },
];

export const PREVIEW_HOTSPOTS: HotspotClusterItem[] = [
  {
    hotspot_id: 'hs-01',
    cluster_id: 0,
    complaint_count: 14,
    center_latitude: 33.6865,
    center_longitude: 73.0472,
    radius_km: 0.48,
    category_distribution: [
      { category_id: 4, category_name: 'Sewerage', count: 9 },
      { category_id: 3, category_name: 'Water', count: 5 },
    ],
    complaint_ids: [101, 98, 84],
    earliest_complaint_at: '2026-12-08T08:00:00Z',
    latest_complaint_at: '2026-12-19T11:30:00Z',
  },
  {
    hotspot_id: 'hs-02',
    cluster_id: 1,
    complaint_count: 11,
    center_latitude: 33.6942,
    center_longitude: 73.0124,
    radius_km: 0.42,
    category_distribution: [
      { category_id: 1, category_name: 'Roads', count: 8 },
      { category_id: 5, category_name: 'Streetlights', count: 3 },
    ],
    complaint_ids: [102, 79],
    earliest_complaint_at: '2026-12-10T12:00:00Z',
    latest_complaint_at: '2026-12-19T14:22:00Z',
  },
];

export const PREVIEW_GEO_POINTS: GeographicComplaintPoint[] = PREVIEW_COMPLAINTS.map((c) => ({
  id: c.id,
  tracking_id: c.tracking_id,
  title: c.title,
  category_name: c.category_name,
  status: c.status,
  priority: c.priority,
  latitude: c.latitude,
  longitude: c.longitude,
  is_demo: true,
}));

export const PREVIEW_USERS = [
  { id: 1, full_name: 'Ayesha Siddiqui', email: 'ayesha.demo@civicai.local', role: 'citizen' as const, department: '—', is_active: true, joined: '2026-10-12' },
  { id: 2, full_name: 'Bilal Ahmed', email: 'bilal.demo@civicai.local', role: 'citizen' as const, department: '—', is_active: true, joined: '2026-11-04' },
  { id: 3, full_name: 'Engr. Tariq Mahmood', email: 'tariq.officer@civicai.local', role: 'officer' as const, department: 'Sewerage & Sanitation', is_active: true, joined: '2026-09-18' },
  { id: 4, full_name: 'Engr. Nadia Raza', email: 'nadia.officer@civicai.local', role: 'officer' as const, department: 'Lighting & Electrical', is_active: true, joined: '2026-09-20' },
  { id: 5, full_name: 'Engr. Kamran Qureshi', email: 'kamran.officer@civicai.local', role: 'officer' as const, department: 'Roads & Infrastructure', is_active: false, joined: '2026-08-30' },
  { id: 6, full_name: 'Sarah Mansoor', email: 'admin.ops@civicai.local', role: 'admin' as const, department: 'Central Governance', is_active: true, joined: '2026-08-01' },
];
