export type NotificationSeverity = 'info' | 'warning' | 'success' | 'alert';

export interface NotificationItemData {
  id: number | string;
  user_id?: number | string;
  complaint_id?: number | string | null;
  title: string;
  message: string;
  notification_type?: string;
  is_read: boolean;
  severity?: NotificationSeverity;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationItemData[];
  total: number;
  unread_count: number;
  page: number;
  page_size: number;
}
