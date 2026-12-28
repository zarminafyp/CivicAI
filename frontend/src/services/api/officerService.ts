import type {
  Complaint,
  ComplaintFilterParams,
  ComplaintHistoryEntry,
  DuplicateMatchListResponse,
  DuplicateMatchRecord,
  OfficerDepartmentContext,
  ResolutionImageUploadResponse,
  ResolutionRecord,
  ResolveComplaintRequest,
  SkipLimitResponse,
  UpdateComplaintStatusRequest,
} from '@/types';
import { apiClient } from './apiClient';
import { API_CONFIG, IMAGE_UPLOAD_RULES } from './apiConfig';
import { validateComplaintImages } from './complaintService';

export const officerService = {
  async getDepartmentContext(): Promise<OfficerDepartmentContext> {
    const response = await apiClient.get<OfficerDepartmentContext>(
      API_CONFIG.endpoints.users.officerDepartment,
    );
    return response.data;
  },

  async listAssignedComplaints(
    params: ComplaintFilterParams = {},
  ): Promise<SkipLimitResponse<Complaint>> {
    const response = await apiClient.get<SkipLimitResponse<Complaint>>(
      API_CONFIG.endpoints.officer.assigned,
      { params },
    );
    return response.data;
  },

  async listDepartmentComplaints(
    params: ComplaintFilterParams = {},
  ): Promise<SkipLimitResponse<Complaint>> {
    const response = await apiClient.get<SkipLimitResponse<Complaint>>(
      API_CONFIG.endpoints.officer.department,
      { params },
    );
    return response.data;
  },

  async getAssignedComplaintDetail(id: number | string): Promise<Complaint> {
    const response = await apiClient.get<Complaint>(
      API_CONFIG.endpoints.officer.assignedById(id),
    );
    return response.data;
  },

  async getDepartmentComplaintDetail(id: number | string): Promise<Complaint> {
    const response = await apiClient.get<Complaint>(
      API_CONFIG.endpoints.officer.departmentById(id),
    );
    return response.data;
  },

  async getDepartmentHistory(id: number | string): Promise<ComplaintHistoryEntry[]> {
    const response = await apiClient.get<ComplaintHistoryEntry[]>(
      API_CONFIG.endpoints.officer.departmentHistory(id),
    );
    return response.data;
  },

  async getDepartmentDuplicates(id: number | string): Promise<DuplicateMatchListResponse> {
    const response = await apiClient.get<DuplicateMatchListResponse>(
      API_CONFIG.endpoints.officer.departmentDuplicates(id),
    );
    return response.data;
  },

  async reviewDepartmentDuplicate(
    complaintId: number | string,
    matchId: number | string,
    reviewStatus: 'confirmed_duplicate' | 'dismissed',
  ): Promise<DuplicateMatchRecord> {
    const response = await apiClient.patch<DuplicateMatchRecord>(
      API_CONFIG.endpoints.officer.reviewDepartmentDuplicate(complaintId, matchId),
      { review_status: reviewStatus },
    );
    return response.data;
  },

  async updateComplaintStatus(
    id: number | string,
    payload: UpdateComplaintStatusRequest,
  ): Promise<Complaint> {
    const response = await apiClient.patch<Complaint>(
      API_CONFIG.endpoints.officer.updateStatus(id),
      payload,
    );
    return response.data;
  },

  async resolveComplaint(
    id: number | string,
    payload: ResolveComplaintRequest,
  ): Promise<ResolutionRecord> {
    const response = await apiClient.post<ResolutionRecord>(
      API_CONFIG.endpoints.officer.resolve(id),
      payload,
    );
    return response.data;
  },

  async uploadResolutionEvidence(
    complaintId: number | string,
    resolutionId: number | string,
    files: File[],
  ): Promise<ResolutionImageUploadResponse> {
    const validationError = validateComplaintImages(files);
    if (validationError) {
      throw new Error(validationError);
    }

    const formData = new FormData();
    files.forEach((file) => {
      formData.append(IMAGE_UPLOAD_RULES.formFieldName, file);
    });

    const response = await apiClient.post<ResolutionImageUploadResponse>(
      API_CONFIG.endpoints.officer.resolveImages(complaintId, resolutionId),
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    );
    return response.data;
  },
};
