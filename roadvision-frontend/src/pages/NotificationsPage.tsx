import React, { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pagination } from '../components/Pagination';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  ChevronRight,
  Search,
  CheckCheck,
  RefreshCw,
  ExternalLink,
  Flame,
  Radio,
  Clock,
  Filter,
  Sparkles,
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { NotificationItem } from '../types';
import { PageHeader } from '../components/ui/PageHeader';

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    isLoading,
    isConnected,
    emergencyBroadcast,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  } = useNotifications();

  const [activeTab, setActiveTab] = useState<'ALL' | 'UNREAD' | 'INCIDENT' | 'URGENT'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    setPage(0);
  }, [activeTab, searchQuery]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshNotifications();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      // 1. Tab filter
      if (activeTab === 'UNREAD' && item.read) return false;
      if (activeTab === 'URGENT' && item.type !== 'URGENT' && item.type !== 'WARNING') return false;
      if (activeTab === 'INCIDENT' && !item.incidentId) return false;

      // 2. Search query filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = item.title?.toLowerCase().includes(query);
        const matchesMsg = item.message?.toLowerCase().includes(query);
        const matchesTicket = item.ticketCode?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesMsg && !matchesTicket) return false;
      }

      return true;
    });
  }, [notifications, activeTab, searchQuery]);

  const formatTimestamp = (dateStr: string) => {
    if (!dateStr) return 'Vừa xong';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffMins < 1) return 'Vừa xong';
      if (diffMins < 60) return `${diffMins} phút trước`;
      if (diffHours < 24) return `${diffHours} giờ trước`;
      if (diffDays < 7) return `${diffDays} ngày trước`;
      return date.toLocaleDateString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const getTypeBadge = (type: NotificationItem['type']) => {
    switch (type) {
      case 'URGENT':
        return {
          icon: <Flame className="w-4 h-4 text-rose-600 shrink-0" />,
          bg: 'bg-rose-50 text-rose-700 border-rose-200',
          label: 'Khẩn cấp',
        };
      case 'WARNING':
        return {
          icon: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />,
          bg: 'bg-amber-50 text-amber-700 border-amber-200',
          label: 'Cảnh báo',
        };
      case 'SUCCESS':
        return {
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />,
          bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          label: 'Hoàn thành',
        };
      default:
        return {
          icon: <Info className="w-4 h-4 text-blue-600 shrink-0" />,
          bg: 'bg-blue-50 text-blue-700 border-blue-200',
          label: 'Thông tin',
        };
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Header Banner đồng bộ */}
      <PageHeader
        eyebrow="Cập nhật mới nhất"
        eyebrowIcon={<Bell className="w-4 h-4 text-blue-600" />}
        eyebrowClassName="text-blue-700"
        title="Thông báo của bạn"
        description="Theo dõi tiến độ xử lý các phản ánh bạn đã gửi và các cảnh báo giao thông quan trọng."
        rightContent={
          <>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                isConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-500 border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span>{isConnected ? 'Trực tuyến' : 'Đang kết nối'}</span>
              <span className="text-slate-300">•</span>
              <span className="font-mono">{notifications.length} tin</span>
            </span>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing || isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              title="Làm mới danh sách"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
              <span>Làm mới</span>
            </button>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllAsRead()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                title="Đánh dấu tất cả thông báo đã đọc"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Đã đọc tất cả ({unreadCount})</span>
              </button>
            )}
          </>
        }
      />

      {/* 3. Cảnh báo khẩn cấp hệ thống (Nếu có active) */}
      {emergencyBroadcast?.active && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 shadow-sm flex items-start gap-3">
          <Radio className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 animate-pulse" />
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-rose-600 text-white">
                {emergencyBroadcast.title || 'Cảnh báo khẩn cấp'}
              </span>
              <span className="text-[11px] text-rose-500 font-mono">
                {emergencyBroadcast.timestamp ? formatTimestamp(emergencyBroadcast.timestamp) : 'Hiện tại'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-rose-800 font-medium">
              {emergencyBroadcast.message}
            </p>
          </div>
        </div>
      )}

      {/* 4. Thanh điều hướng Tab & Tìm kiếm */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <button
              onClick={() => setActiveTab('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'ALL'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Tất cả ({notifications.length})
            </button>
            <button
              onClick={() => setActiveTab('UNREAD')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'UNREAD'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>Chưa đọc</span>
              {unreadCount > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    activeTab === 'UNREAD' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('INCIDENT')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'INCIDENT'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Tiến độ sửa chữa
            </button>
            <button
              onClick={() => setActiveTab('URGENT')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'URGENT'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Khẩn cấp
            </button>
          </div>

          {/* Ô tìm kiếm */}
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo nội dung, mã phản ánh..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5. Danh sách thông báo */}
      {filteredNotifications.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-500 flex items-center justify-center mx-auto mb-4">
            <Bell className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-800">Chưa có thông báo nào</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1.5 leading-relaxed">
            {searchQuery
              ? `Không có thông báo nào khớp với "${searchQuery}". Bạn thử tìm với từ khóa khác nhé.`
              : activeTab === 'UNREAD'
              ? 'Bạn đã xem hết tất cả thông báo mới rồi!'
              : 'Hiện tại chưa có thông báo nào mới gửi đến bạn.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotifications.slice(page * pageSize, (page + 1) * pageSize).map((item) => {
            const badge = getTypeBadge(item.type);
            return (
              <div
                key={item.id}
                className={`p-4 rounded-2xl border transition-all duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  item.read
                    ? 'bg-white border-slate-200/80 hover:border-slate-300'
                    : 'bg-blue-50/40 border-blue-200 shadow-xs'
                }`}
              >
                {/* Nội dung bên trái */}
                <div className="flex items-start gap-3.5 flex-1">
                  <div className="mt-0.5 p-2 rounded-xl bg-white border border-slate-100 shadow-2xs shrink-0">
                    {badge.icon}
                  </div>
                  <div className="space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.read && (
                        <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" title="Chưa đọc" />
                      )}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.bg}`}>
                        {badge.label}
                      </span>
                      {item.ticketCode && (
                        <span className="text-[10px] font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                          {item.ticketCode}
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatTimestamp(item.createdAt)}
                      </span>
                    </div>

                    <h4 className={`text-sm ${item.read ? 'font-semibold text-slate-800' : 'font-bold text-slate-900'}`}>
                      {item.title}
                    </h4>

                    <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                      {item.message}
                    </p>
                  </div>
                </div>

                {/* Nút tác vụ bên phải */}
                <div className="flex items-center gap-2 self-end sm:self-center shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 w-full sm:w-auto justify-end">
                  {item.incidentId && (
                    <button
                      onClick={() => {
                        if (!item.read) markAsRead(item.id);
                        navigate(`/incidents/${item.incidentId}`);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      <span>Xem chi tiết</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                  {!item.read && (
                    <button
                      onClick={() => markAsRead(item.id)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                      title="Đánh dấu đã đọc"
                    >
                      Đã đọc
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <Pagination
            currentPage={page}
            totalPages={Math.ceil(filteredNotifications.length / pageSize) || 1}
            totalElements={filteredNotifications.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(0);
            }}
          />
        </div>
      )}
    </div>
  );
};
