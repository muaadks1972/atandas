import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../contexts/AuthContext';
import { playApprovalSound } from '../utils/audio';

const NotificationBell = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [pendingCount, setPendingCount] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const lastUnreadRef = useRef(null);
  const initializedRef = useRef(false);

  const canApprove = user && user.role !== 'موظف';

  const fetchCounts = async () => {
    try {
      const [notifRes, kpiRes] = await Promise.all([
        api.get('/notifications/unread-count').catch(() => ({ data: { unread_count: 0 } })),
        canApprove ? api.get('/dashboard/kpis').catch(() => ({ data: { pending_requests: 0 } })) : Promise.resolve({ data: { pending_requests: 0 } })
      ]);
      const newUnread = notifRes.data.unread_count || 0;
      setUnreadNotifs(newUnread);
      setPendingCount(kpiRes.data.pending_requests || 0);

      // If unread count went UP, peek at the newest notification and chime for approvals
      if (initializedRef.current && lastUnreadRef.current !== null && newUnread > lastUnreadRef.current) {
        try {
          const listRes = await api.get('/notifications');
          const latest = Array.isArray(listRes.data) ? listRes.data[0] : null;
          if (latest && !latest.read) {
            const t = String(latest.type || '');
            if (t === 'موافقة_إجازة' || t === 'موافقة_إجازة_مرحلية' || t === 'إجازة_نيابة') {
              playApprovalSound();
            }
          }
        } catch (err) {
          console.debug('Notification peek failed:', err?.message);
        }
      }
      lastUnreadRef.current = newUnread;
      initializedRef.current = true;
    } catch (err) {
      console.debug('Notification counts fetch failed:', err?.message);
    }
  };

  useEffect(() => {
    fetchCounts();
    const interval = setInterval(fetchCounts, 15000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const totalBadge = canApprove ? pendingCount + unreadNotifs : unreadNotifs;

  return (
    <div className="fixed top-16 left-2 sm:top-4 sm:left-4 z-40 flex items-center gap-3" data-testid="notification-bell-container">
      {canApprove && pendingCount > 0 && (
        <button
          onClick={() => navigate('/leave-requests')}
          className="glass-card-dense px-3 sm:px-4 py-2 flex items-center gap-2 hover:-translate-y-0.5 transition-transform border-2 border-warning/40"
          data-testid="pending-requests-alert"
        >
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-warning opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-warning"></span>
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-100 text-xs sm:text-sm" data-testid="pending-requests-count">
            {pendingCount} طلب بانتظار مراجعتك
          </span>
        </button>
      )}

      <button
        onClick={() => navigate('/notifications')}
        className="glass-card-dense w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center hover:-translate-y-0.5 transition-transform relative"
        data-testid="notification-bell-button"
      >
        <Bell className="text-primary" size={20} />
        {totalBadge > 0 && (
          <span
            className="absolute -top-1 -right-1 bg-danger text-white text-xs font-bold rounded-full min-w-[20px] h-5 flex items-center justify-center px-1"
            data-testid="notification-badge"
          >
            {totalBadge > 99 ? '99+' : totalBadge}
          </span>
        )}
      </button>
    </div>
  );
};

export default NotificationBell;
