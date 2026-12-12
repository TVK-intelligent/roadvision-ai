import React from 'react';
import { Link } from 'react-router-dom';
import { useNotifications } from '../../context/NotificationContext';
import { Bell, ChevronRight, CheckCircle2 } from 'lucide-react';

interface DashboardNotificationCardProps {
  title?: string;
  emptyText?: string;
}

export const DashboardNotificationCard: React.FC<DashboardNotificationCardProps> = ({
  title = 'Thông báo mới nhất',
  emptyText = 'Hiện chưa có thông báo mới nào.',
}) => {
  const { notifications, unreadCount, markAsRead } = useNotifications();
  const recent = notifications.slice(0, 4);

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-3.5 h-full">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
              {unreadCount > 99 ? '99+' : unreadCount} mới
            </span>
          )}
        </div>
        <Link
          to="/notifications"
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5"
        >
          <span>Xem tất cả</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {recent.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-6 gap-2 text-slate-400">
          <CheckCircle2 className="w-6 h-6 text-emerald-500" />
          <p className="text-xs text-slate-500">{emptyText}</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {recent.map((noti) => {
            const target = noti.incidentId ? `/incidents/${noti.incidentId}` : '/notifications';
            return (
              <Link
                key={noti.id}
                to={target}
                onClick={() => {
                  if (!noti.read) markAsRead(noti.id);
                }}
                className={`block py-2.5 px-2.5 -mx-2.5 rounded-lg hover:bg-slate-50 transition-colors ${
                  !noti.read ? 'bg-blue-50/40' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {!noti.read && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 line-clamp-1">
                        {noti.title}
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                        {noti.message}
                      </p>
                    </div>
                  </div>
                  {noti.createdAt && (
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {new Date(noti.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
