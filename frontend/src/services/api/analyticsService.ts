import type {
  AIAnalyticsOverviewResponse,
  AnalyticsDateRange,
  CategoryAnalyticsItem,
  ComplaintTrendPoint,
  DashboardOverviewResponse,
  DepartmentAnalyticsItem,
  DuplicateAnalyticsResponse,
  EscalationAnalyticsResponse,
  FeedbackAnalyticsResponse,
  GeographicComplaintResponse,
  HotspotAnalysisResponse,
  OfficerAnalyticsItem,
  PriorityAnalyticsResponse,
  ResolutionAnalyticsResponse,
  SLAAnalyticsResponse,
  SkipLimitResponse,
  StatusAnalyticsResponse,
} from '@/types';
import { apiClient } from './apiClient';
import { API_CONFIG } from './apiConfig';

export const analyticsService = {
  async getOverview(range?: AnalyticsDateRange): Promise<DashboardOverviewResponse> {
    const response = await apiClient.get<DashboardOverviewResponse>(
      API_CONFIG.endpoints.analytics.overview,
      { params: range },
    );
    return response.data;
  },

  async getStatusBreakdown(range?: AnalyticsDateRange): Promise<StatusAnalyticsResponse> {
    const response = await apiClient.get<StatusAnalyticsResponse>(
      API_CONFIG.endpoints.analytics.status,
      { params: range },
    );
    return response.data;
  },

  async getCategoryDistribution(
    range?: AnalyticsDateRange,
  ): Promise<CategoryAnalyticsItem[]> {
    const response = await apiClient.get<{ items: CategoryAnalyticsItem[] }>(
      API_CONFIG.endpoints.analytics.categories,
      { params: range },
    );
    return response.data.items;
  },

  async getDepartmentPerformance(
    range?: AnalyticsDateRange,
  ): Promise<DepartmentAnalyticsItem[]> {
    const response = await apiClient.get<{ items: DepartmentAnalyticsItem[] }>(
      API_CONFIG.endpoints.analytics.departments,
      { params: range },
    );
    return response.data.items;
  },

  async getPriorityDistribution(
    range?: AnalyticsDateRange,
  ): Promise<PriorityAnalyticsResponse> {
    const response = await apiClient.get<PriorityAnalyticsResponse>(
      API_CONFIG.endpoints.analytics.priorities,
      { params: range },
    );
    return response.data;
  },

  async getSlaAnalytics(range?: AnalyticsDateRange): Promise<SLAAnalyticsResponse> {
    const response = await apiClient.get<SLAAnalyticsResponse>(
      API_CONFIG.endpoints.analytics.sla,
      { params: range },
    );
    return response.data;
  },

  async getEscalationAnalytics(
    range?: AnalyticsDateRange,
  ): Promise<EscalationAnalyticsResponse> {
    const response = await apiClient.get<EscalationAnalyticsResponse>(
      API_CONFIG.endpoints.analytics.escalations,
      { params: range },
    );
    return response.data;
  },

  async getOfficerAnalytics(
    params?: AnalyticsDateRange & { department_id?: number; skip?: number; limit?: number },
  ): Promise<SkipLimitResponse<OfficerAnalyticsItem>> {
    const response = await apiClient.get<SkipLimitResponse<OfficerAnalyticsItem>>(
      API_CONFIG.endpoints.analytics.officers,
      { params },
    );
    return response.data;
  },

  async getResolutionAnalytics(
    range?: AnalyticsDateRange,
  ): Promise<ResolutionAnalyticsResponse> {
    const response = await apiClient.get<ResolutionAnalyticsResponse>(
      API_CONFIG.endpoints.analytics.resolutions,
      { params: range },
    );
    return response.data;
  },

  async getFeedbackAnalytics(
    range?: AnalyticsDateRange,
  ): Promise<FeedbackAnalyticsResponse> {
    const response = await apiClient.get<FeedbackAnalyticsResponse>(
      API_CONFIG.endpoints.analytics.feedback,
      { params: range },
    );
    return response.data;
  },

  async getComplaintTrends(
    params?: AnalyticsDateRange & { interval?: 'day' | 'week' | 'month' },
  ): Promise<ComplaintTrendPoint[]> {
    const response = await apiClient.get<{ interval: string; items: ComplaintTrendPoint[] }>(
      API_CONFIG.endpoints.analytics.trends,
      { params },
    );
    return response.data.items;
  },

  async getGeographicLocations(
    params?: AnalyticsDateRange & { precision?: number; skip?: number; limit?: number },
  ): Promise<GeographicComplaintResponse> {
    const response = await apiClient.get<GeographicComplaintResponse>(
      API_CONFIG.endpoints.analytics.locations,
      { params },
    );
    return response.data;
  },

  async getHotspots(params?: {
    eps_km?: number;
    min_samples?: number;
    start_date?: string;
    end_date?: string;
    category_id?: number;
    status?: string;
  }): Promise<HotspotAnalysisResponse> {
    const response = await apiClient.get<HotspotAnalysisResponse>(
      API_CONFIG.endpoints.analytics.hotspots,
      { params },
    );
    return response.data;
  },

  async getAiAnalytics(range?: AnalyticsDateRange): Promise<AIAnalyticsOverviewResponse> {
    const response = await apiClient.get<AIAnalyticsOverviewResponse>(
      API_CONFIG.endpoints.analytics.ai,
      { params: range },
    );
    return response.data;
  },

  async getDuplicateAnalytics(range?: AnalyticsDateRange): Promise<DuplicateAnalyticsResponse> {
    const response = await apiClient.get<DuplicateAnalyticsResponse>(
      API_CONFIG.endpoints.analytics.duplicates,
      { params: range },
    );
    return response.data;
  },
};
