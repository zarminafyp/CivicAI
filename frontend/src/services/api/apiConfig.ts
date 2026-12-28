import { getResolvedApiBaseUrl, isBackendConfigured } from '@/utils';

export const IMAGE_UPLOAD_RULES = {
  maxFiles: 5,
  maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
  allowedExtensionsLabel: 'JPG, JPEG, PNG, WEBP',
  formFieldName: 'files',
} as const;

export const API_CONFIG = {
  get baseUrl(): string {
    return getResolvedApiBaseUrl();
  },
  get isConfigured(): boolean {
    return isBackendConfigured();
  },
  timeoutMs: 20000,
  endpoints: {
    health: '/health',
    auth: {
      register: '/auth/register',
      login: '/auth/login',
      me: '/auth/me',
      changePassword: '/auth/change-password',
    },
    users: {
      citizenProfile: '/users/citizen/profile',
      officerDepartment: '/users/officer/department',
    },
    catalog: {
      departments: '/departments',
      categories: '/categories',
    },
    locations: {
      search: '/locations/search',
      reverse: '/locations/reverse',
    },
    complaints: {
      classifyPreview: '/complaints/classify-preview',
      create: '/complaints',
      my: '/complaints/my',
      myById: (id: number | string) => `/complaints/my/${id}`,
      myHistory: (id: number | string) => `/complaints/my/${id}/history`,
      trackByTrackingId: (trackingId: string) =>
        `/complaints/track/${encodeURIComponent(trackingId)}`,
      myFeedback: (id: number | string) => `/complaints/my/${id}/feedback`,
      myReopen: (id: number | string) => `/complaints/my/${id}/reopen`,
      images: (id: number | string) => `/complaints/${id}/images`,
      resolutions: (id: number | string) => `/complaints/${id}/resolutions`,
      resolutionImages: (id: number | string, resolutionId: number | string) =>
        `/complaints/${id}/resolutions/${resolutionId}/images`,
    },
    officer: {
      assigned: '/complaints/assigned',
      assignedById: (id: number | string) => `/complaints/assigned/${id}`,
      updateStatus: (id: number | string) => `/complaints/assigned/${id}/status`,
      resolve: (id: number | string) => `/complaints/assigned/${id}/resolve`,
      resolveImages: (id: number | string, resolutionId: number | string) =>
        `/complaints/assigned/${id}/resolutions/${resolutionId}/images`,
      department: '/complaints/department',
      departmentById: (id: number | string) => `/complaints/department/${id}`,
      departmentHistory: (id: number | string) => `/complaints/department/${id}/history`,
      departmentDuplicates: (id: number | string) => `/complaints/department/${id}/duplicates`,
      reviewDepartmentDuplicate: (id: number | string, matchId: number | string) =>
        `/complaints/department/${id}/duplicates/${matchId}/review`,
    },
    admin: {
      complaints: '/admin/complaints',
      overdueComplaints: '/admin/complaints/overdue',
      escalateOverdue: '/admin/complaints/escalate-overdue',
      complaintById: (id: number | string) => `/admin/complaints/${id}`,
      overridePriority: (id: number | string) => `/admin/complaints/${id}/priority`,
      reassignDepartment: (id: number | string) => `/admin/complaints/${id}/department`,
      reviewDepartment: (id: number | string) => `/admin/complaints/${id}/department-review`,
      assignOfficer: (id: number | string) => `/admin/complaints/${id}/officer`,
      updateStatus: (id: number | string) => `/admin/complaints/${id}/status`,
      assignments: (id: number | string) => `/admin/complaints/${id}/assignments`,
      history: (id: number | string) => `/admin/complaints/${id}/history`,
      duplicates: (id: number | string) => `/admin/complaints/${id}/duplicates`,
      reviewDuplicate: (id: number | string, matchId: number | string) =>
        `/admin/complaints/${id}/duplicates/${matchId}/review`,
      globalDuplicates: '/admin/duplicates',
      feedback: '/admin/feedback',
      complaintFeedback: (id: number | string) => `/admin/complaints/${id}/feedback`,
      exportComplaintsReport: '/admin/reports/complaints/export',
      users: '/admin/users',
      userById: (id: number | string) => `/admin/users/${id}`,
      userStatus: (id: number | string) => `/admin/users/${id}/status`,
      officers: '/admin/officers',
      officerById: (id: number | string) => `/admin/officers/${id}`,
      officerStatus: (id: number | string) => `/admin/officers/${id}/status`,
      departments: '/admin/departments',
      departmentById: (id: number | string) => `/admin/departments/${id}`,
      departmentStatus: (id: number | string) => `/admin/departments/${id}/status`,
      categories: '/admin/categories',
      categoryById: (id: number | string) => `/admin/categories/${id}`,
      categoryStatus: (id: number | string) => `/admin/categories/${id}/status`,
    },
    analytics: {
      overview: '/admin/analytics/overview',
      status: '/admin/analytics/complaints/status',
      departments: '/admin/analytics/departments',
      categories: '/admin/analytics/categories',
      priorities: '/admin/analytics/priorities',
      sla: '/admin/analytics/sla',
      escalations: '/admin/analytics/escalations',
      officers: '/admin/analytics/officers',
      resolutions: '/admin/analytics/resolutions',
      feedback: '/admin/analytics/feedback',
      trends: '/admin/analytics/trends',
      locations: '/admin/analytics/locations',
      hotspots: '/admin/analytics/hotspots',
      ai: '/admin/analytics/ai',
      duplicates: '/admin/analytics/duplicates',
    },
    notifications: {
      root: '/notifications',
      unreadCount: '/notifications/unread-count',
      markRead: (id: number | string) => `/notifications/${id}/read`,
      markAllRead: '/notifications/read-all',
    },
  },
} as const;
