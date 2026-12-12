import React, { useState, useEffect, useRef } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { incidentApi } from '../services/incidentApi';
import { Incident } from '../types';
import { StatusBadge } from './StatusBadge';
import {
  getDefaultWorkspaceRoute,
  getRoleVisualMeta,
  getSearchFallbackRoute,
  getStaffTeamScope,
  shouldRedirectAfterRoleSwitch,
} from '../utils/roleHelpers';
import {
  Menu,
  Search,
  Bell,
  UserCircle,
  LogIn,
  LogOut,
  ChevronDown,
  ChevronRight,
  Loader2,
  X,
  Eye,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Info,
  MapPin,
  Star,
  Radio,
  Settings,
  Compass,
  HardHat,
  FileText,
} from 'lucide-react';
import { AuthModal } from './AuthModal';
import { AccountProfileModal } from './AccountProfileModal';

interface TopbarProps {
  onOpenMobileSidebar: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileSidebar }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, switchRoleWithCredentials } = useAuth();
  const { notifications, unreadCount, isConnected, emergencyBroadcast, markAsRead, markAllAsRead } = useNotifications();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState<boolean>(false);
  const [isNotiOpen, setIsNotiOpen] = useState<boolean>(false);

  // Trạng thái tìm kiếm toàn hệ thống
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<Incident[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState<boolean>(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const roleMeta = getRoleVisualMeta(user);
  const staffScope = getStaffTeamScope(user);
  const defaultWorkspace = getDefaultWorkspaceRoute(user);

  const getPageTitle = (pathname: string) => {
    if (pathname === '/') return 'Trang chủ';
    if (pathname.startsWith('/map')) return 'Bản đồ sự cố';
    if (pathname.startsWith('/reports')) return 'Danh sách sự cố';
    if (pathname.startsWith('/report')) return 'Báo sự cố';
    if (pathname.startsWith('/inspection-tasks') || pathname === '/tasks') return 'Nhiệm vụ khảo sát';
    if (pathname.startsWith('/construction-tasks')) return 'Nhiệm vụ thi công';
    if (pathname.startsWith('/my-team')) return 'Tổ đội của tôi';
    if (pathname.startsWith('/dispatch')) return 'Điều phối xử lý';
    if (pathname.startsWith('/analytics') || pathname.startsWith('/admin/analytics')) return 'Thống kê & Báo cáo';
    if (pathname.startsWith('/admin/teams')) return 'Đội ngũ & Nhân sự';
    if (pathname.startsWith('/admin/users')) return 'Tài khoản & Vai trò';
    if (pathname.startsWith('/admin/settings') || pathname === '/settings') return 'Cài đặt hệ thống';
    if (pathname.startsWith('/my-reports')) return 'Phản ánh của tôi';
    if (pathname.startsWith('/notifications')) return 'Thông báo';
    if (pathname.startsWith('/feedback')) return 'Đánh giá sửa chữa';
    if (pathname.startsWith('/leaderboard')) return 'Bảng xếp hạng';
    if (pathname.startsWith('/photo-guide')) return 'Hướng dẫn chụp ảnh';
    if (pathname.startsWith('/incidents/')) return 'Chi tiết sự cố';
    return 'RoadVision';
  };

  const formatTimeAgo = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'Vừa xong';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} phút trước`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} giờ trước`;
    const days = Math.floor(hours / 24);
    return `${days} ngày trước`;
  };

  // Tự động tìm kiếm tức thì với Debounce 250ms (hỗ trợ cả Khách, Công dân, Staff & Admin)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        if (user?.role === 'ROLE_ADMIN' || user?.role === 'ROLE_STAFF') {
          const res = await incidentApi.getIncidents({ search: trimmed, page: 0, size: 6 });
          if (!cancelled) {
            setSearchResults(res.data?.content || []);
            setIsSearchOpen(true);
          }
        } else {
          const q = trimmed.toLowerCase();
          const res = await incidentApi.getPublicMapIncidents();
          const list = res.data || [];
          let matched = list
            .filter(
              (item) =>
                item.ticketCode?.toLowerCase().includes(q) ||
                item.title?.toLowerCase().includes(q) ||
                item.address?.toLowerCase().includes(q) ||
                item.zoneName?.toLowerCase().includes(q) ||
                String(item.id) === trimmed.replace(/^#/, '')
            )
            .slice(0, 6);

          if (matched.length === 0 && /^(#?rc-|\d+$)/i.test(trimmed)) {
            try {
              const single = await incidentApi.lookupIncident(trimmed);
              if (single.data) matched = [single.data];
            } catch {
              // Không khớp mã phiếu hoặc ID
            }
          }

          if (!cancelled) {
            setSearchResults(matched);
            setIsSearchOpen(true);
          }
        }
      } catch (err) {
        console.warn('Lỗi tra cứu sự cố:', err);
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, user?.role]);

  // Đóng dropdown khi click bên ngoài
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleQuickSwitch = async (roleOrEmail: string) => {
    setIsUserMenuOpen(false);
    try {
      const nextUser = await switchRoleWithCredentials(roleOrEmail);
      if (shouldRedirectAfterRoleSwitch(location.pathname)) {
        navigate(getDefaultWorkspaceRoute(nextUser));
      }
    } catch {
      // Lỗi đã được ghi log trong AuthContext
    }
  };

  const handleSelectIncident = (incidentId: number) => {
    setIsSearchOpen(false);
    setIsMobileSearchOpen(false);
    setSearchQuery('');
    navigate(`/incidents/${incidentId}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchResults.length > 0) {
      handleSelectIncident(searchResults[0].id);
    } else if (searchQuery.trim()) {
      const trimmed = searchQuery.trim();
      setIsSearchOpen(false);
      setIsMobileSearchOpen(false);
      if (/^(#?rc-|\d+$)/i.test(trimmed)) {
        setSearchQuery('');
        navigate(`/incidents/${encodeURIComponent(trimmed.replace(/^#/, ''))}`);
        return;
      }
      navigate(getSearchFallbackRoute(user, searchQuery));
    }
  };

  return (
    <>
      <div className="sticky top-0 z-30">
        {/* BANNER BÁO ĐỘNG KHẨN CẤP - CHỈ DÀNH CHO KỸ THUẬT VIÊN / ĐỘI THI CÔNG */}
        {emergencyBroadcast?.active && user?.role === 'ROLE_STAFF' && (
          <div className="bg-rose-600 text-white px-4 py-2 flex items-center justify-between text-xs font-semibold shadow-md border-b border-rose-700 animate-pulse">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <Radio className="w-4 h-4 text-white shrink-0 animate-ping" />
              <span className="font-bold tracking-wide uppercase text-[10px] bg-rose-800 px-2 py-0.5 rounded shrink-0">
                {emergencyBroadcast.title || 'CẢNH BÁO KHẨN CẤP'}
              </span>
              <span className="truncate">
                {emergencyBroadcast.message || 'Ưu tiên xử lý ngay các điểm sụt lún, ngập úng nguy hiểm để đảm bảo an toàn giao thông!'}
              </span>
            </div>
          </div>
        )}

        <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200/90 px-4 md:px-6 flex items-center justify-between gap-3">
        {/* 1. Bên Trái: Nút Drawer Mobile + Tiêu đề trang + Tìm kiếm nhanh */}
        <div className="flex items-center gap-3 flex-1 min-w-0 max-w-2xl">
          {/* Nút Hamburger chỉ hiện trên Mobile (Desktop thu gọn ngay tại Sidebar) */}
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="md:hidden w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            title="Mở menu điều hướng"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Tiêu đề trang */}
          <div className="flex items-center gap-2.5 shrink-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 leading-tight whitespace-nowrap">
              {getPageTitle(location.pathname)}
            </h1>
          </div>

          {/* Ô tìm kiếm nhanh kiểu SaaS với Dropdown kết quả tức thì */}
          <div ref={searchContainerRef} className="relative w-full max-w-xs xl:max-w-sm hidden lg:block ml-2">
            <form onSubmit={handleSearchSubmit}>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => {
                    if (searchQuery.trim().length >= 2) setIsSearchOpen(true);
                  }}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm mã phiếu, tên đường, vị trí..."
                  className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all text-slate-800 placeholder-slate-400"
                />
                {isSearching ? (
                  <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
                ) : searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults([]);
                      setIsSearchOpen(false);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
            </form>

            {/* Menu Popover kết quả tìm kiếm */}
            {isSearchOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden z-50 text-xs animate-in fade-in max-h-96 flex flex-col">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>Kết quả tìm kiếm ({searchResults.length})</span>
                  {searchQuery && <span className="font-mono text-blue-600">"{searchQuery}"</span>}
                </div>

                <div className="overflow-y-auto p-1.5 divide-y divide-slate-100 max-h-80">
                  {searchResults.length > 0 ? (
                    searchResults.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => handleSelectIncident(item.id)}
                        className="p-2.5 rounded-lg hover:bg-blue-50/50 cursor-pointer transition-colors flex items-start gap-2.5 group"
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-10 h-10 rounded-md object-cover bg-slate-100 shrink-0 border border-slate-200"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-md bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                            <AlertCircle className="w-5 h-5" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-semibold text-blue-700 text-[11px]">
                              {item.ticketCode}
                            </span>
                            <StatusBadge status={item.status} />
                          </div>
                          <p className="font-medium text-slate-800 text-xs truncate mt-0.5 group-hover:text-blue-600 transition-colors">
                            {item.title}
                          </p>
                          {item.address && (
                            <p className="text-[11px] text-slate-500 truncate flex items-center gap-1 mt-0.5">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{item.address}</span>
                            </p>
                          )}
                        </div>
                        <Eye className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0 mt-1" />
                      </div>
                    ))
                  ) : !isSearching && searchQuery.trim().length >= 2 ? (
                    <div className="p-6 text-center text-slate-500">
                      <AlertCircle className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                      <p className="font-medium text-slate-700">Không tìm thấy sự cố nào</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Thử tìm bằng mã phiếu (ví dụ: RC-...), tên đường hoặc địa chỉ.
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 text-center text-slate-400 text-[11px]">
                      Nhập ít nhất 2 ký tự để tìm kiếm sự cố...
                    </div>
                  )}
                </div>

                <div className="px-3.5 py-1.5 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-400 flex items-center justify-between">
                  <span>Nhấn Enter để xem chi tiết</span>
                  <span className="font-mono">ESC để đóng</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2. Bên Phải: Ngữ cảnh tổ đội, Thông báo, Tài khoản */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Nút tìm kiếm trên Mobile */}
          <button
            type="button"
            onClick={() => setIsMobileSearchOpen(!isMobileSearchOpen)}
            className="lg:hidden w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition-colors cursor-pointer"
            title="Tìm kiếm sự cố"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Chip ngữ cảnh vận hành / tổ đội (chỉ hiện từ xl để tránh chèn ép tiêu đề ở màn hình vừa) */}
          {user && (
            <Link
              to={defaultWorkspace}
              className={`hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${roleMeta.badgeClass} hover:opacity-90`}
              title="Đến trang làm việc chính"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${roleMeta.dotClass}`} />
              <span className="truncate max-w-[180px]">
                {user.role === 'ROLE_STAFF'
                  ? user.teamName || roleMeta.shortLabel
                  : roleMeta.shortLabel}
              </span>
            </Link>
          )}

          {/* Chuông thông báo Real-time WebSocket */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsNotiOpen(!isNotiOpen)}
              className="relative w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition-colors cursor-pointer"
              title="Thông báo"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.5 min-w-[18px] h-[18px] rounded-full bg-rose-600 text-white font-bold text-[10px] flex items-center justify-center ring-2 ring-white animate-pulse shadow-xs leading-none">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Dropdown Danh sách thông báo */}
            {isNotiOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsNotiOpen(false)} />
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl border border-slate-200 shadow-xl z-40 overflow-hidden animate-in fade-in flex flex-col max-h-[500px]">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-xs text-slate-900">Thông báo</h3>
                      {unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px] leading-none">
                          {unreadCount} mới
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {isConnected ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 font-medium" title="Đang nhận thông báo trực tiếp">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Trực tuyến
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-medium" title="Đang thử kết nối lại">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          Ngoại tuyến
                        </span>
                      )}
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllAsRead()}
                          className="text-[11px] text-blue-600 hover:text-blue-800 font-medium ml-1 cursor-pointer"
                        >
                          Đọc tất cả
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="py-10 text-center text-slate-400 flex flex-col items-center gap-2">
                        <Bell className="w-8 h-8 opacity-40 text-slate-300" />
                        <span className="text-xs">Chưa có thông báo nào</span>
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => {
                            if (!item.read) markAsRead(item.id);
                            if (item.incidentId) {
                              navigate(`/incidents/${item.incidentId}`);
                              setIsNotiOpen(false);
                            }
                          }}
                          className={`p-3.5 flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer text-left ${
                            !item.read ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <div className="mt-0.5 shrink-0">
                            {item.type === 'SUCCESS' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                            {item.type === 'URGENT' && <AlertCircle className="w-4 h-4 text-rose-600" />}
                            {item.type === 'WARNING' && <AlertTriangle className="w-4 h-4 text-amber-600" />}
                            {item.type === 'INFO' && <Info className="w-4 h-4 text-blue-600" />}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-0.5">
                              <h4 className={`text-xs font-semibold truncate ${!item.read ? 'text-slate-900' : 'text-slate-700'}`}>
                                {item.title}
                              </h4>
                              {!item.read && (
                                <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" title="Chưa đọc" />
                              )}
                            </div>
                            <p className="text-xs text-slate-600 leading-snug line-clamp-2">
                              {item.message}
                            </p>
                            <div className="flex items-center justify-between gap-2 mt-1.5 text-[10px] text-slate-400 font-mono">
                              <span>{formatTimeAgo(item.createdAt)}</span>
                              {item.ticketCode && (
                                <span className="text-blue-600 font-semibold">{item.ticketCode}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="p-2.5 border-t border-slate-100 bg-slate-50/80 text-center">
                    <Link
                      to="/notifications"
                      onClick={() => setIsNotiOpen(false)}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Xem tất cả thông báo</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Khối người dùng (Điểm quản lý tài khoản & chuyển role 1-Click tập trung) */}
          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                  {user.fullName ? user.fullName.charAt(0).toUpperCase() : <UserCircle className="w-5 h-5" />}
                </div>
                <div className="hidden sm:flex flex-col text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-900 leading-tight truncate max-w-[130px]">
                      {user.fullName}
                    </span>
                    {user.role === 'ROLE_CITIZEN' && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 leading-none" title="Điểm uy tín người dân">
                        <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                        {user.reputationScore ?? 50}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 leading-tight truncate max-w-[140px]">
                    {roleMeta.roleLabel}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
              </button>

              {isUserMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setIsUserMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-60 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-40 text-xs animate-in fade-in">
                    <div className="px-3.5 py-2.5 border-b border-slate-100">
                      <p className="font-semibold text-slate-900 truncate">{user.fullName}</p>
                      <p className="text-slate-500 text-[11px] font-mono truncate">{user.phone || user.email}</p>
                      {user.teamName && (
                        <p className="text-[11px] text-slate-600 font-medium mt-1 truncate">
                          Đội: {user.teamName}
                        </p>
                      )}
                      {user.role === 'ROLE_CITIZEN' && (
                        <div className="mt-2 p-2 bg-gradient-to-r from-amber-50 to-orange-50 rounded-md border border-amber-200/60 flex items-center justify-between">
                          <span className="text-[11px] font-medium text-amber-900 flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            Điểm uy tín
                          </span>
                          <span className="text-xs font-bold text-amber-700 bg-white/80 px-2 py-0.5 rounded shadow-xs">
                            {user.reputationScore ?? 50} / 100
                          </span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        setIsAuthModalOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <UserCircle className="w-4 h-4 text-slate-400" />
                      <span>Đổi tài khoản / Đăng nhập khác</span>
                    </button>

                    {user.role === 'ROLE_STAFF' && (
                      <>
                        <Link
                          to={defaultWorkspace}
                          onClick={() => setIsUserMenuOpen(false)}
                          className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors"
                        >
                          {staffScope === 'CONSTRUCTION' ? (
                            <HardHat className="w-4 h-4 text-amber-500" />
                          ) : (
                            <Compass className="w-4 h-4 text-teal-600" />
                          )}
                          <span>
                            {staffScope === 'CONSTRUCTION' ? 'Nhiệm vụ Thi công' : 'Nhiệm vụ Khảo sát'}
                          </span>
                        </Link>
                        <Link
                          to="/reports"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors"
                        >
                          <FileText className="w-4 h-4 text-sky-500" />
                          <span>Danh sách sự cố</span>
                        </Link>
                      </>
                    )}

                    {user.role === 'ROLE_CITIZEN' && (
                      <Link
                        to="/my-reports"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors"
                      >
                        <FileText className="w-4 h-4 text-slate-400" />
                        <span>Phản ánh của tôi</span>
                      </Link>
                    )}

                    {user.role === 'ROLE_ADMIN' && (
                      <>
                        <Link
                          to="/dispatch"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors"
                        >
                          <FileText className="w-4 h-4 text-rose-500" />
                          <span>Điều phối xử lý</span>
                        </Link>
                        <Link
                          to="/admin/users"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors"
                        >
                          <ShieldCheck className="w-4 h-4 text-emerald-500" />
                          <span>Tài khoản & Vai trò</span>
                        </Link>
                        <Link
                          to="/admin/settings"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors"
                        >
                          <Settings className="w-4 h-4 text-slate-500" />
                          <span>Cài đặt hệ thống</span>
                        </Link>
                      </>
                    )}

                    {/* Chuyển nhanh tài khoản demo (1-Click) */}
                    <div className="px-3 py-2.5 border-t border-slate-100 bg-slate-50/70">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                        Đổi vai trò nhanh (Mẫu)
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleQuickSwitch('admin@roadcare.gov.vn')}
                          className={`px-2 py-1.5 rounded-md text-left font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                            user.role === 'ROLE_ADMIN'
                              ? 'bg-rose-100 text-rose-800 font-bold border border-rose-200'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                          <span>Quản trị</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickSwitch('ks.hanoi.1@roadcare.gov.vn')}
                          className={`px-2 py-1.5 rounded-md text-left font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                            user.role === 'ROLE_STAFF' && staffScope === 'INSPECTION'
                              ? 'bg-teal-100 text-teal-800 font-bold border border-teal-200'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0" />
                          <span>Khảo sát</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickSwitch('tc.hanoi.1@roadcare.gov.vn')}
                          className={`px-2 py-1.5 rounded-md text-left font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                            user.role === 'ROLE_STAFF' && staffScope === 'CONSTRUCTION'
                              ? 'bg-amber-100 text-amber-800 font-bold border border-amber-200'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                          <span>Thi công</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickSwitch('citizen.an@gmail.com')}
                          className={`px-2 py-1.5 rounded-md text-left font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                            user.role === 'ROLE_CITIZEN'
                              ? 'bg-blue-100 text-blue-800 font-bold border border-blue-200'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                          <span>Người dân</span>
                        </button>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 my-1"></div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        setIsProfileModalOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium transition-colors cursor-pointer"
                    >
                      <UserCircle className="w-4 h-4 text-blue-600" />
                      <span>Hồ sơ & Đổi mật khẩu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        logout();
                      }}
                      className="w-full px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 font-medium transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold transition-colors shadow-xs cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Đăng nhập</span>
            </button>
          )}
        </div>
        </header>
      </div>

      {/* Thanh tìm kiếm mở rộng trên Mobile */}
      {isMobileSearchOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 p-3 shadow-md animate-in slide-in-from-top-2 z-20">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm mã phiếu, địa chỉ, sự cố..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </form>
          {searchResults.length > 0 && (
            <div className="mt-2 divide-y divide-slate-100 max-h-60 overflow-y-auto">
              {searchResults.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleSelectIncident(item.id)}
                  className="py-2 flex items-center justify-between text-xs cursor-pointer hover:bg-slate-50 px-1 rounded"
                >
                  <div className="min-w-0 pr-2">
                    <span className="font-mono font-semibold text-blue-600">{item.ticketCode}</span>
                    <p className="truncate text-slate-800 font-medium">{item.title}</p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal đăng nhập / đổi tài khoản */}
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      <AccountProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
    </>
  );
};
