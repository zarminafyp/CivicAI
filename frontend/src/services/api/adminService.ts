import type {
  AdminComplaintFilterParams,
  AdminComplaintReportResponse,
  AdminFeedbackFilterParams,
  AdminFeedbackItem,
  AdminUserFilterParams,
  AdminUserUpdateRequest,
  AuthUser,
  Complaint,
  ComplaintAssignmentRecord,
  ComplaintCategory,
  ComplaintHistoryEntry,
  ComplaintStatus,
  Department,
  DuplicateMatchListResponse,
  DuplicateMatchRecord,
  GlobalDuplicateFilterParams,
  GlobalDuplicateQueueItem,
  PriorityOverrideRequest,
  SkipLimitResponse,
  UserRole,
} from '@/types';
import { apiClient } from './apiClient';
import { API_CONFIG } from './apiConfig';

function cleanComplaintFilters(params: AdminComplaintFilterParams = {}) {
  return {
    ...params,
    status: params.status || undefined,
    priority: params.priority || undefined,
    search: params.search?.trim() || undefined,
    category_id: params.category_id || undefined,
    department_id: params.department_id || undefined,
    assigned_officer_id: params.assigned_officer_id || undefined,
    start_date: params.start_date || undefined,
    end_date: params.end_date || undefined,
  };
}

export const adminService = {
  async listAllComplaints(
    params: AdminComplaintFilterParams = {},
  ): Promise<SkipLimitResponse<Complaint>> {
    const response = await apiClient.get<SkipLimitResponse<Complaint>>(
      API_CONFIG.endpoints.admin.complaints,
      { params: cleanComplaintFilters(params) },
    );
    return response.data;
  },

  async listOverdueComplaints(
    params: { skip?: number; limit?: number } = {},
  ): Promise<SkipLimitResponse<Complaint>> {
    const response = await apiClient.get<SkipLimitResponse<Complaint>>(
      API_CONFIG.endpoints.admin.overdueComplaints,
      { params },
    );
    return response.data;
  },

  async escalateAllOverdue(): Promise<{
    eligible_count: number;
    escalated_count: number;
    skipped_count: number;
    already_escalated_count: number;
  }> {
    const response = await apiClient.post(API_CONFIG.endpoints.admin.escalateOverdue);
    return response.data;
  },

  async getComplaintAuditDetail(id: number | string): Promise<Complaint> {
    const response = await apiClient.get<Complaint>(
      API_CONFIG.endpoints.admin.complaintById(id),
    );
    return response.data;
  },

  async getComplaintHistory(id: number | string): Promise<ComplaintHistoryEntry[]> {
    const response = await apiClient.get<ComplaintHistoryEntry[]>(
      API_CONFIG.endpoints.admin.history(id),
    );
    return response.data;
  },

  async getComplaintAssignments(id: number | string): Promise<ComplaintAssignmentRecord[]> {
    const response = await apiClient.get<ComplaintAssignmentRecord[]>(
      API_CONFIG.endpoints.admin.assignments(id),
    );
    return response.data;
  },

  async getComplaintDuplicates(id: number | string): Promise<DuplicateMatchListResponse> {
    const response = await apiClient.get<DuplicateMatchListResponse>(
      API_CONFIG.endpoints.admin.duplicates(id),
    );
    return response.data;
  },

  async reviewDuplicateMatch(
    complaintId: number | string,
    matchId: number | string,
    reviewStatus: 'confirmed_duplicate' | 'dismissed',
  ): Promise<DuplicateMatchRecord> {
    const response = await apiClient.patch<DuplicateMatchRecord>(
      API_CONFIG.endpoints.admin.reviewDuplicate(complaintId, matchId),
      { review_status: reviewStatus },
    );
    return response.data;
  },

  async overridePriority(
    id: number | string,
    payload: PriorityOverrideRequest,
  ): Promise<Complaint> {
    if (!payload.reason.trim()) {
      throw new Error('A mandatory reason is required to override complaint priority.');
    }
    const response = await apiClient.patch<Complaint>(
      API_CONFIG.endpoints.admin.overridePriority(id),
      payload,
    );
    return response.data;
  },

  async reassignDepartment(
    complaintId: number | string,
    departmentId: number | string,
    reason?: string,
  ): Promise<Complaint> {
    const response = await apiClient.patch<Complaint>(
      API_CONFIG.endpoints.admin.reassignDepartment(complaintId),
      { department_id: Number(departmentId), reason: reason || undefined },
    );
    return response.data;
  },

  async reviewDepartment(
    complaintId: number | string,
    departmentId: number | string,
    reason: string,
  ): Promise<Complaint> {
    const response = await apiClient.post<Complaint>(
      API_CONFIG.endpoints.admin.reviewDepartment(complaintId),
      { department_id: Number(departmentId), reason },
    );
    return response.data;
  },

  async assignOfficer(
    complaintId: number | string,
    officerId: number | string,
    reason?: string,
    knownActiveCount?: number,
  ): Promise<Complaint> {
    if (typeof knownActiveCount === 'number' && knownActiveCount >= 20) {
      throw new Error(
        'Assignment blocked: This officer already holds 20/20 active complaints (maximum workload reached).',
      );
    }
    const response = await apiClient.patch<Complaint>(
      API_CONFIG.endpoints.admin.assignOfficer(complaintId),
      { officer_id: Number(officerId), reason: reason || undefined },
    );
    return response.data;
  },

  async updateComplaintStatus(
    complaintId: number | string,
    status: Exclude<ComplaintStatus, 'resolved'>,
    remarks?: string,
  ): Promise<Complaint> {
    const response = await apiClient.patch<Complaint>(
      API_CONFIG.endpoints.admin.updateStatus(complaintId),
      { status, remarks: remarks || undefined },
    );
    return response.data;
  },

  async listUsers(params: AdminUserFilterParams = {}): Promise<SkipLimitResponse<AuthUser>> {
    const cleanParams = {
      ...params,
      role: params.role || undefined,
      department_id: params.department_id || undefined,
      search: params.search?.trim() || undefined,
    };
    const response = await apiClient.get<SkipLimitResponse<AuthUser>>(
      API_CONFIG.endpoints.admin.users,
      { params: cleanParams },
    );
    return response.data;
  },

  async getUserById(userId: number | string): Promise<AuthUser> {
    const response = await apiClient.get<AuthUser>(API_CONFIG.endpoints.admin.userById(userId));
    return response.data;
  },

  async updateUser(userId: number | string, payload: AdminUserUpdateRequest): Promise<AuthUser> {
    const response = await apiClient.patch<AuthUser>(
      API_CONFIG.endpoints.admin.userById(userId),
      payload,
    );
    return response.data;
  },

  async listGlobalDuplicates(
    params: GlobalDuplicateFilterParams = {},
  ): Promise<SkipLimitResponse<GlobalDuplicateQueueItem>> {
    const response = await apiClient.get<SkipLimitResponse<GlobalDuplicateQueueItem>>(
      API_CONFIG.endpoints.admin.globalDuplicates,
      {
        params: {
          ...params,
          review_status: params.review_status || undefined,
          department_id: params.department_id || undefined,
          category_id: params.category_id || undefined,
        },
      },
    );
    return response.data;
  },

  async listFeedback(
    params: AdminFeedbackFilterParams = {},
  ): Promise<SkipLimitResponse<AdminFeedbackItem>> {
    const response = await apiClient.get<SkipLimitResponse<AdminFeedbackItem>>(
      API_CONFIG.endpoints.admin.feedback,
      {
        params: {
          ...params,
          department_id: params.department_id || undefined,
          officer_id: params.officer_id || undefined,
          start_date: params.start_date || undefined,
          end_date: params.end_date || undefined,
        },
      },
    );
    return response.data;
  },

  async getComplaintFeedback(complaintId: number | string): Promise<AdminFeedbackItem[]> {
    const response = await apiClient.get<AdminFeedbackItem[]>(
      API_CONFIG.endpoints.admin.complaintFeedback(complaintId),
    );
    return response.data;
  },

  async exportComplaintsReportCsv(params: AdminComplaintFilterParams = {}): Promise<Blob> {
    const response = await apiClient.get<Blob>(
      API_CONFIG.endpoints.admin.exportComplaintsReport,
      {
        params: { ...cleanComplaintFilters(params), format: 'csv' },
        responseType: 'blob',
      },
    );
    return response.data;
  },

  async exportComplaintsReportJson(
    params: AdminComplaintFilterParams = {},
  ): Promise<AdminComplaintReportResponse> {
    const response = await apiClient.get<AdminComplaintReportResponse>(
      API_CONFIG.endpoints.admin.exportComplaintsReport,
      {
        params: { ...cleanComplaintFilters(params), format: 'json' },
      },
    );
    return response.data;
  },

  async toggleUserStatus(userId: number | string, isActive: boolean): Promise<AuthUser> {
    const response = await apiClient.patch<AuthUser>(
      API_CONFIG.endpoints.admin.userStatus(userId),
      { is_active: isActive },
    );
    return response.data;
  },

  async createUser(payload: {
    full_name: string;
    email: string;
    password: string;
    role: UserRole;
    department_id?: number;
    phone?: string;
  }): Promise<AuthUser> {
    const response = await apiClient.post<AuthUser>(API_CONFIG.endpoints.admin.users, payload);
    return response.data;
  },

  async listOfficers(params: { department_id?: number | string; is_active?: boolean; search?: string; skip?: number; limit?: number } = {}): Promise<AuthUser[]> {
    const response = await apiClient.get<SkipLimitResponse<AuthUser>>(
      API_CONFIG.endpoints.admin.officers,
      { params: { skip: 0, limit: 100, ...params } },
    );
    return response.data.items;
  },

  async createOfficer(payload: {
    full_name: string;
    email: string;
    password: string;
    department_id: number;
    phone?: string;
  }): Promise<AuthUser> {
    const response = await apiClient.post<AuthUser>(
      API_CONFIG.endpoints.admin.officers,
      payload,
    );
    return response.data;
  },

  async assignOfficerDepartment(officerId: number | string, departmentId: number | string): Promise<AuthUser> {
    const response = await apiClient.patch<AuthUser>(
      API_CONFIG.endpoints.admin.officerById(officerId),
      { department_id: Number(departmentId) },
    );
    return response.data;
  },

  async updateOfficer(
    officerId: number | string,
    payload: {
      full_name?: string;
      department_id?: number;
      phone?: string | null;
      address?: string | null;
    },
  ): Promise<AuthUser> {
    const response = await apiClient.patch<AuthUser>(
      API_CONFIG.endpoints.admin.officerById(officerId),
      payload,
    );
    return response.data;
  },

  async toggleOfficerStatus(officerId: number | string, isActive: boolean): Promise<AuthUser> {
    const response = await apiClient.patch<AuthUser>(
      API_CONFIG.endpoints.admin.officerStatus(officerId),
      { is_active: isActive },
    );
    return response.data;
  },

  async listDepartments(params: { search?: string; is_active?: boolean; skip?: number; limit?: number } = {}): Promise<Department[]> {
    const response = await apiClient.get<SkipLimitResponse<Department>>(
      API_CONFIG.endpoints.admin.departments,
      { params: { skip: 0, limit: 100, ...params } },
    );
    return response.data.items;
  },

  async createDepartment(payload: {
    name: string;
    code: string;
    description?: string | null;
  }): Promise<Department> {
    const response = await apiClient.post<Department>(
      API_CONFIG.endpoints.admin.departments,
      payload,
    );
    return response.data;
  },

  async updateDepartment(
    departmentId: number | string,
    payload: { name?: string; code?: string; description?: string | null },
  ): Promise<Department> {
    const response = await apiClient.patch<Department>(
      API_CONFIG.endpoints.admin.departmentById(departmentId),
      payload,
    );
    return response.data;
  },

  async toggleDepartmentStatus(departmentId: number | string, isActive: boolean): Promise<Department> {
    const response = await apiClient.patch<Department>(
      API_CONFIG.endpoints.admin.departmentStatus(departmentId),
      { is_active: isActive },
    );
    return response.data;
  },

  async listCategories(params: { search?: string; department_id?: number | string; is_active?: boolean } = {}): Promise<ComplaintCategory[]> {
    const response = await apiClient.get<SkipLimitResponse<ComplaintCategory>>(
      API_CONFIG.endpoints.admin.categories,
      { params: { skip: 0, limit: 100, ...params } },
    );
    return response.data.items;
  },

  async createCategory(payload: {
    name: string;
    default_department_id: number;
    slug?: string;
    description?: string | null;
    default_sla_hours?: number;
  }): Promise<ComplaintCategory> {
    const response = await apiClient.post<ComplaintCategory>(
      API_CONFIG.endpoints.admin.categories,
      payload,
    );
    return response.data;
  },

  async updateCategory(
    categoryId: number | string,
    payload: {
      name?: string;
      slug?: string;
      description?: string | null;
      default_department_id?: number;
      default_sla_hours?: number;
    },
  ): Promise<ComplaintCategory> {
    const response = await apiClient.patch<ComplaintCategory>(
      API_CONFIG.endpoints.admin.categoryById(categoryId),
      payload,
    );
    return response.data;
  },

  async toggleCategoryStatus(categoryId: number | string, isActive: boolean): Promise<ComplaintCategory> {
    const response = await apiClient.patch<ComplaintCategory>(
      API_CONFIG.endpoints.admin.categoryStatus(categoryId),
      { is_active: isActive },
    );
    return response.data;
  },
};
