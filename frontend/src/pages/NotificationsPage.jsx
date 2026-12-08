import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellOff, CheckCheck } from 'lucide-react';
import Button from '../components/Button';
import Badge from '../components/Badge';
import EmptyState from '../components/EmptyState';
import NotificationCard from '../components/NotificationCard';

export default function NotificationsPage() {
  const navigate = useNavigate();
  // Real notifications will load from GET /api/notifications in Phase 5.
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('all'); // all | unread

  const unreadCount = useMemo(
    () => items.filter((n) => !n.read).length,
    [items]
  );

  const visibleItems = useMemo(
    () => (filter === 'unread' ? items.filter((n) => !n.read) : items),
    [filter, items]
  );

  const markRead = (id) => {
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllRead = () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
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
          <Badge variant="warning">Pending Backend — Phase 5</Badge>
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

      {visibleItems.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title="No Notifications Yet"
          description="Real alerts for potential matches, ownership verification requests, claim approvals/rejections, collection readiness, and recoveries will appear here once Phase 5 backend notifications are connected."
        />
      ) : (
        <div className="space-y-3">
          {visibleItems.map((notification) => (
            <NotificationCard
              key={notification.id}
              notification={notification}
              onMarkRead={markRead}
              onAction={(n) => navigate(n.actionRoute || '/app/overview')}
            />
          ))}
        </div>
      )}
    </div>
  );
}
