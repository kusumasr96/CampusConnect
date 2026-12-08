import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const SOCKET_BASE = API_BASE.replace(/\/api\/?$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Unable to load notifications');
  return result;
}

function notificationsFromResponse(response) {
  const payloads = [response, response?.data];
  let payload = null;
  for (const candidate of payloads) {
    if (Array.isArray(candidate) || Array.isArray(candidate?.notifications)) {
      payload = candidate;
      break;
    }
  }
  const notifications = Array.isArray(payload) ? payload : payload?.notifications;
  if (
    !Array.isArray(notifications) ||
    notifications.some((notification) => !notification || typeof notification !== 'object' || !notification.id)
  ) {
    throw new Error('The server returned an invalid notifications response.');
  }

  const unreadCount = Array.isArray(payload)
    ? notifications.filter((notification) => !notification.is_read).length
    : Number(payload.unreadCount ?? notifications.filter((notification) => !notification.is_read).length);
  if (!Number.isSafeInteger(unreadCount) || unreadCount < 0) {
    throw new Error('The server returned an invalid unread notification count.');
  }
  return { notifications, unreadCount };
}

export default function NotificationsBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');
  const notificationIds = useRef(new Set());

  const loadNotifications = useCallback(async () => {
    try {
      const response = await request('/notifications');
      const result = notificationsFromResponse(response);
      notificationIds.current = new Set(result.notifications.map((notification) => notification.id));
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const timer = window.setInterval(loadNotifications, 30000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    const socket = io(SOCKET_BASE, { withCredentials: true });
    const handleNewNotification = (notification) => {
      if (!notification || typeof notification !== 'object' || !notification.id) return;
      if (notificationIds.current.has(notification.id)) return;
      notificationIds.current.add(notification.id);
      setNotifications((current) => [notification, ...current].slice(0, 50));
      if (!notification.is_read) {
        setUnreadCount((current) => current + 1);
      }
    };
    socket.on('new_notification', handleNewNotification);
    return () => {
      socket.off('new_notification', handleNewNotification);
      socket.disconnect();
    };
  }, []);

  const markRead = async (notification) => {
    if (notification.is_read) return;
    try {
      await request(`/notifications/${encodeURIComponent(notification.id)}/read`, { method: 'PATCH' });
      setNotifications((current) => current.map((item) => item.id === notification.id
        ? { ...item, is_read: true }
        : item));
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (markError) {
      setError(markError.message);
    }
  };

  const handleNotificationClick = async (notification) => {
    await markRead(notification);
    setOpen(false);
    if (notification.type === 'NEW_MESSAGE' && notification.conversationId) {
      navigate(`/messages?conversationId=${encodeURIComponent(notification.conversationId)}`);
    } else if (notification.type === 'LOW_ATTENDANCE') {
      navigate('/attendance');
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => { setOpen((current) => !current); loadNotifications(); }}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-5 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <section className="absolute right-0 z-50 mt-2 max-h-96 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
          <header className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
          </header>
          {error && <p role="alert" className="px-4 py-3 text-xs text-rose-700">{error}</p>}
          {!error && notifications.length === 0 && (
            <p className="px-4 py-6 text-sm text-slate-500">You have no notifications.</p>
          )}
          <ul>
            {notifications.map((notification) => (
              <li key={notification.id}>
                <button
                  type="button"
                  onClick={() => handleNotificationClick(notification)}
                  className={`w-full border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${
                    notification.is_read ? 'bg-white' : 'bg-indigo-50/60'
                  }`}
                >
                  <span className="block whitespace-pre-wrap text-sm text-slate-800">{notification.message}</span>
                  <time className="mt-1 block text-xs text-slate-500" dateTime={notification.created_at}>
                    {new Date(notification.created_at).toLocaleString()}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
