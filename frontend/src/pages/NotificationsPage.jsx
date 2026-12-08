import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { BellOff, CheckCheck } from 'lucide-react';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import NotificationCard from '../components/NotificationCard';
import { notificationService } from '../services/notificationService';
import { extractApiError } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { refreshUnreadCount } = useOutletContext();
  const { addToast } = useToast();

  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState('all'); // all | unread
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await notificationService.listNotifications();
      setItems(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const visibleItems = useMemo(
    () => (filter === 'unread' ? items.filter((n) => !n.is_read) : items),
    [filter, items]
  );

  const markRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      await loadNotifications();
      refreshUnreadCount?.();
    } catch (err) {
      addToast({ type: 'error', title: 'Error', message: extractApiError(err) });
    }
  };

  const markAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      await loadNotifications();
      refreshUnreadCount?.();
    } catch (err) {
      addToast({ type: 'error', title: 'Error', message: extractApiError(err) });
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
              filter === 'all'
                ? 'bg-violet-50 text-[#6D28D9]'
                : 'text-[#64748B] hover:bg-slate-50'
            }`}
          >
            All Notifications ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
              filter === 'unread'
                ? 'bg-violet-50 text-[#6D28D9]'
                : 'text-[#64748B] hover:bg-slate-50'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <Button
          variant="outline"
          size="sm"
          icon={CheckCheck}
          onClick={markAllRead}
          disabled={unreadCount === 0}
        >
          Mark All as Read
        </Button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading notifications..." />
      ) : error ? (
        <ErrorState
          title="Could Not Load Notifications"
          message={error}
          onRetry={loadNotifications}
        />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title="No Notifications Yet"
          description="Real alerts for potential matches, ownership verification requests, claim approvals/rejections, and collection readiness will appear here automatically in Phase 4 & Phase 5."
        />
      ) : (
        <div className="space-y-3">
          {visibleItems.map((notification) => (
            <NotificationCard
              key={notification.id}
              notification={{
                ...notification,
                type: notification.notification_type,
                read: notification.is_read,
                timestamp: new Date(notification.created_at).toLocaleString(),
              }}
              onMarkRead={markRead}
              onAction={() => {
                const t = notification.notification_type;
                if (t === 'match') return navigate('/app/matches');
                if (t === 'verification' || t === 'verification_submitted' || t === 'claim_initiated') return navigate('/app/verification');
                if (t === 'review_required' || t === 'approval' || t === 'rejection') return navigate('/app/claims');
                if (t === 'recovery_ready' || t === 'recovered') return navigate('/app/recovery');
                return navigate('/app/overview');
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
