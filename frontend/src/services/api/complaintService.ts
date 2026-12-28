import type {
  Complaint,
  ComplaintCategory,
  ComplaintClassifyPreviewRequest,
  ComplaintClassifyPreviewResponse,
  ComplaintFilterParams,
  ComplaintHistoryEntry,
  ComplaintImage,
  ComplaintImageUploadResponse,
  CreateComplaintRequest,
  Department,
  FeedbackRecord,
  LocationSearchResponse,
  ResolutionImage,
  ResolutionRecord,
  ReverseGeocodeResponse,
  SkipLimitResponse,
  SubmitFeedbackRequest,
} from '@/types';
import { apiClient } from './apiClient';
import { API_CONFIG, IMAGE_UPLOAD_RULES } from './apiConfig';

export function validateComplaintImages(files: File[], existingCount = 0): string | null {
  if (files.length + existingCount > IMAGE_UPLOAD_RULES.maxFiles) {
    return `You can attach at most ${IMAGE_UPLOAD_RULES.maxFiles} images total.`;
  }

  for (const file of files) {
    if (!(IMAGE_UPLOAD_RULES.allowedMimeTypes as readonly string[]).includes(file.type)) {
      return `"${file.name}" is not a supported format. Allowed formats: JPEG, JPG, PNG, WEBP.`;
    }
    if (file.size > IMAGE_UPLOAD_RULES.maxFileSizeBytes) {
      return `"${file.name}" exceeds the 5 MB per-image size limit.`;
    }
  }

  return null;
}

/**
 * Strips duplicated `/api/v1` when download_url already includes it and apiClient baseURL ends with `/api/v1`.
 */
function normalizeProtectedPath(url: string): string {
  const base = apiClient.defaults.baseURL ?? '';
  if (base.endsWith('/api/v1') && url.startsWith('/api/v1/')) {
    return url.slice('/api/v1'.length);
  }
  return url;
}

export const complaintService = {
  async listCategories(params: { search?: string; department_id?: number | string } = {}): Promise<ComplaintCategory[]> {
    const response = await apiClient.get<SkipLimitResponse<ComplaintCategory>>(
      API_CONFIG.endpoints.catalog.categories,
      { params: { skip: 0, limit: 50, ...params } },
    );
    return response.data.items;
  },

  async listDepartments(params: { search?: string } = {}): Promise<Department[]> {
    const response = await apiClient.get<SkipLimitResponse<Department>>(
      API_CONFIG.endpoints.catalog.departments,
      { params: { skip: 0, limit: 50, ...params } },
    );
    return response.data.items;
  },

  async listMyComplaints(
    params: ComplaintFilterParams = {},
  ): Promise<SkipLimitResponse<Complaint>> {
    const response = await apiClient.get<SkipLimitResponse<Complaint>>(
      API_CONFIG.endpoints.complaints.my,
      { params },
    );
    return response.data;
  },

  async getMyComplaintById(id: number | string): Promise<Complaint> {
    const response = await apiClient.get<Complaint>(
      API_CONFIG.endpoints.complaints.myById(id),
    );
    return response.data;
  },

  async trackByTrackingId(trackingId: string): Promise<Complaint> {
    const response = await apiClient.get<Complaint>(
      API_CONFIG.endpoints.complaints.trackByTrackingId(trackingId.trim()),
    );
    return response.data;
  },

  async getMyComplaintHistory(id: number | string): Promise<ComplaintHistoryEntry[]> {
    const response = await apiClient.get<ComplaintHistoryEntry[]>(
      API_CONFIG.endpoints.complaints.myHistory(id),
    );
    return response.data;
  },

  async previewCategoryClassification(
    payload: ComplaintClassifyPreviewRequest,
    options?: { signal?: AbortSignal },
  ): Promise<ComplaintClassifyPreviewResponse> {
    const response = await apiClient.post<ComplaintClassifyPreviewResponse>(
      API_CONFIG.endpoints.complaints.classifyPreview,
      payload,
      {
        signal: options?.signal,
        timeout: 60000,
      },
    );
    return response.data;
  },

  async searchLocations(
    query: string,
    options?: {
      limit?: number;
      city?: string;
      province?: string;
      lat?: number;
      lng?: number;
      signal?: AbortSignal;
    },
  ): Promise<LocationSearchResponse> {
    const response = await apiClient.get<LocationSearchResponse>(
      API_CONFIG.endpoints.locations.search,
      {
        params: {
          q: query,
          limit: options?.limit ?? 6,
          ...(options?.city ? { city: options.city } : {}),
          ...(options?.province ? { province: options.province } : {}),
          ...(typeof options?.lat === 'number' ? { lat: options.lat } : {}),
          ...(typeof options?.lng === 'number' ? { lng: options.lng } : {}),
        },
        signal: options?.signal,
        timeout: 20000,
      },
    );
    return response.data;
  },

  async reverseGeocode(
    latitude: number,
    longitude: number,
    options?: { signal?: AbortSignal },
  ): Promise<ReverseGeocodeResponse> {
    const response = await apiClient.get<ReverseGeocodeResponse>(
      API_CONFIG.endpoints.locations.reverse,
      {
        params: { latitude, longitude },
        signal: options?.signal,
        timeout: 20000,
      },
    );
    return response.data;
  },

  async createComplaint(payload: CreateComplaintRequest): Promise<Complaint> {
    const response = await apiClient.post<Complaint>(
      API_CONFIG.endpoints.complaints.create,
      payload,
      // First-time cold load of XLM-R + E5 v2.1 on CPU can exceed the 20s default
      { timeout: 120000 },
    );
    return response.data;
  },

  async uploadComplaintImages(
    complaintId: number | string,
    files: File[],
    onProgress?: (percent: number) => void,
  ): Promise<ComplaintImageUploadResponse> {
    const validationError = validateComplaintImages(files);
    if (validationError) {
      throw new Error(validationError);
    }

    const formData = new FormData();
    files.forEach((file) => {
      formData.append(IMAGE_UPLOAD_RULES.formFieldName, file);
    });

    const response = await apiClient.post<ComplaintImageUploadResponse>(
      API_CONFIG.endpoints.complaints.images(complaintId),
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (onProgress && evt.total) {
            onProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      },
    );
    return response.data;
  },

  async listComplaintImages(complaintId: number | string): Promise<ComplaintImage[]> {
    const response = await apiClient.get<ComplaintImage[]>(
      API_CONFIG.endpoints.complaints.images(complaintId),
    );
    return response.data;
  },

  async listResolutions(complaintId: number | string): Promise<ResolutionRecord[]> {
    const response = await apiClient.get<ResolutionRecord[]>(
      API_CONFIG.endpoints.complaints.resolutions(complaintId),
    );
    return response.data;
  },

  async listResolutionImages(
    complaintId: number | string,
    resolutionId: number | string,
  ): Promise<ResolutionImage[]> {
    const response = await apiClient.get<ResolutionImage[]>(
      API_CONFIG.endpoints.complaints.resolutionImages(complaintId, resolutionId),
    );
    return response.data;
  },

  async listMyFeedback(complaintId: number | string): Promise<FeedbackRecord[]> {
    const response = await apiClient.get<FeedbackRecord[]>(
      API_CONFIG.endpoints.complaints.myFeedback(complaintId),
    );
    return response.data;
  },

  async submitFeedback(
    complaintId: number | string,
    payload: SubmitFeedbackRequest,
  ): Promise<FeedbackRecord> {
    const response = await apiClient.post<FeedbackRecord>(
      API_CONFIG.endpoints.complaints.myFeedback(complaintId),
      payload,
    );
    return response.data;
  },

  async reopenComplaint(
    complaintId: number | string,
    reason: string,
  ): Promise<Complaint> {
    const response = await apiClient.post<Complaint>(
      API_CONFIG.endpoints.complaints.myReopen(complaintId),
      { reason },
    );
    return response.data;
  },

  async fetchProtectedImageBlobUrl(protectedUrl: string): Promise<string> {
    const response = await apiClient.get<Blob>(normalizeProtectedPath(protectedUrl), {
      responseType: 'blob',
    });
    return URL.createObjectURL(response.data);
  },
};
