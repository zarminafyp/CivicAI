import type { NotificationListResponse, PageSizeParams } from '@/types';
import { apiClient } from './apiClient';
import { API_CONFIG } from './apiConfig';

export const notificationService = {
  async listNotifications(
    params: PageSizeParams & { is_read?: boolean } = { page: 1, page_size: 10 },
  ): Promise<NotificationListResponse> {
    const response = await apiClient.get<NotificationListResponse>(
      API_CONFIG.endpoints.notifications.root,
      { params },
    );
    return response.data;
  },

  async getUnreadCount(): Promise<number> {
    const response = await apiClient.get<{ unread_count: number }>(
      API_CONFIG.endpoints.notifications.unreadCount,
    );
    return response.data.unread_count;
  },

  async markAsRead(notificationId: number | string): Promise<void> {
    await apiClient.patch(API_CONFIG.endpoints.notifications.markRead(notificationId));
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.patch(API_CONFIG.endpoints.notifications.markAllRead);
  },
};
