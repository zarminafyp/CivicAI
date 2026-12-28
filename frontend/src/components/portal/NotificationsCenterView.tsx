import { BellOff, CheckCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  NotificationItem,
  Pagination,
} from '@/components/common';
import { useAuth } from '@/hooks';
import { notificationService } from '@/services/api';
import type { ApiError, NotificationItemData } from '@/types';
import { PageHeader } from './PageHeader';

interface NotificationsCenterViewProps {
  roleBasePath: '/citizen' | '/officer' | '/admin';
}

export function NotificationsCenterView({ roleBasePath }: NotificationsCenterViewProps) {
  const { backendConfigured } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState<NotificationItemData[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Notifications require an active FastAPI backend connection (GET /api/v1/notifications).',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await notificationService.listNotifications({
        page,
        page_size: pageSize,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured, page]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: number | string) => {
    try {
      await notificationService.markAsRead(id);
      setItems((prev) =>
        prev.map((n) => (String(n.id) === String(id) ? { ...n, is_read: true } : n)),
      );
      window.dispatchEvent(new CustomEvent('civicai:notifications-updated'));
    } catch (err) {
      setError(err as ApiError);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      window.dispatchEvent(new CustomEvent('civicai:notifications-updated'));
    } catch (err) {
      setError(err as ApiError);
    }
  };

  const unreadCount = items.filter((n) => !n.is_read).length;

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Status updates, department assignments, and resolution alerts linked to your account."
        breadcrumbs={[
          { label: 'Dashboard', to: `${roleBasePath}/dashboard` },
          { label: 'Notifications' },
        ]}
        actions={
          items.length > 0 && unreadCount > 0 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleMarkAllRead}
              leftIcon={<CheckCheck className="h-4 w-4" />}
            >
              Mark All Read
            </Button>
          ) : undefined
        }
      />

      {loading ? (
        <LoadingSkeleton variant="table" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadNotifications}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<BellOff className="h-6 w-6" />}
          title="No Notifications Yet"
          description="You are completely caught up. Civic notifications appear here when complaint events occur."
        />
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <NotificationItem
              key={item.id}
              item={item}
              onMarkRead={handleMarkRead}
              onOpenComplaint={(cid) => navigate(`${roleBasePath}/complaints/${cid}`)}
            />
          ))}
          <Pagination
            currentPage={page}
            totalItems={total}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
