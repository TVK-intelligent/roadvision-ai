import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { AuthModal } from './AuthModal';
import {
  Shield,
  LayoutDashboard,
  Map,
  PlusCircle,
  Video,
  FileText,
  Compass,
  HardHat,
  ShieldAlert,
  BarChart3,
  Users,
  UserCheck,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Trophy,
  BookOpen,
  History,
  Settings,
  ClipboardList,
  Bell,
  MessageSquareHeart,
  User,
  LogOut,
  X,
  Star,
  Sparkles,
} from 'lucide-react';

interface SidebarProps {
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed,
  setIsCollapsed,
  isMobileOpen,
  setIsMobileOpen,
}) => {
  const location = useLocation();
  const { user, logout, switchRoleWithCredentials } = useAuth();
  const { unreadCount } = useNotifications();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const navItemClass = (path: string) => `
    flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all duration-150 group relative
    ${
      isActive(path)
        ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-500/25'
        : 'text-slate-400 hover:text-slate-100 hover:bg-[#25324d]'
    }
    ${isCollapsed ? 'justify-center px-2' : ''}
  `;

  const closeMobile = () => setIsMobileOpen(false);

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs md:hidden transition-opacity"
          onClick={closeMobile}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`
          fixed top-0 bottom-0 left-0 z-40 bg-[#192233] border-r border-[#243048] flex flex-col transition-all duration-200 ease-in-out
          ${isCollapsed ? 'w-20' : 'w-64'}
          ${isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        {/* 1. Brand Logo Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#243048]">
          <Link
            to="/"
            onClick={closeMobile}
            className={`flex items-center gap-2.5 overflow-hidden ${isCollapsed ? 'justify-center w-full' : ''}`}
            title="RoadVision - Hệ thống quản lý hạ tầng giao thông"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold shadow-md shadow-blue-500/30 shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col">
                <span className="font-bold text-sm tracking-wide text-white uppercase font-mono">
                  RoadVision
                </span>
                <span className="text-[10px] text-slate-400 font-medium tracking-tight">
                  Quản lý Hạ tầng AI
                </span>
              </div>
            )}
          </Link>

          {/* Nút thu gọn / mở rộng (Desktop) */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden md:flex w-6 h-6 rounded-md text-slate-400 hover:text-white hover:bg-[#25324d] items-center justify-center transition-colors"
            title={isCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* 2. Menu Navigation Links (Cuộn dọc độc lập) */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6 scrollbar-thin scrollbar-thumb-slate-700">
          {/* GROUP 1: MENU CHÍNH */}
          <div>
            {!isCollapsed ? (
              <div className="px-3 pb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Tổng quan & Dịch vụ
              </div>
            ) : (
              <div className="h-2" />
            )}
            <nav className="space-y-1">
              <Link to="/" onClick={closeMobile} className={navItemClass('/')} title="Tổng quan hệ thống">
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>Tổng quan</span>}
              </Link>

              <Link to="/map" onClick={closeMobile} className={navItemClass('/map')} title="Bản đồ không gian GIS">
                <Map className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>Bản đồ số GIS</span>}
              </Link>

              {user?.role !== 'ROLE_ADMIN' && (
                <Link to="/report" onClick={closeMobile} className={navItemClass('/report')} title="Báo sự cố hư hỏng đường">
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  {!isCollapsed && <span>Báo sự cố</span>}
                </Link>
              )}
            </nav>
          </div>

          {/* GROUP 2: TÁC NGHIỆP HIỆN TRƯỜNG (DÀNH RIÊNG CHO STAFF CHUYÊN TRÁCH) */}
          {user?.role === 'ROLE_STAFF' && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Tác nghiệp hiện trường
                </div>
              ) : (
                <div className="border-t border-[#243048] my-2" />
              )}
              <nav className="space-y-1">
                {/* 1. Khảo sát hiện trường: Nhân viên thuộc Tổ Khảo sát (INSPECTION) */}
                {(user?.teamType === 'INSPECTION' || user?.teamType === 'EMERGENCY' || (!user?.teamType && !user?.email?.includes('tc.'))) && (
                  <Link
                    to="/inspection-tasks"
                    onClick={closeMobile}
                    className={navItemClass('/inspection-tasks')}
                    title="Khảo sát đo đạc hiện trường"
                  >
                    <Compass className="w-4 h-4 shrink-0 text-teal-400" />
                    {!isCollapsed && <span>Khảo sát hiện trường</span>}
                  </Link>
                )}

                {/* 3. Thi công sửa chữa: Nhân viên thuộc Tổ Thi công (CONSTRUCTION) */}
                {(user?.teamType === 'CONSTRUCTION' || user?.teamType === 'EMERGENCY' || (!user?.teamType && (user?.email?.includes('tc.') || user?.email?.includes('construct')))) && (
                  <Link
                    to="/construction-tasks"
                    onClick={closeMobile}
                    className={navItemClass('/construction-tasks')}
                    title="Thi công sửa chữa & Nghiệm thu"
                  >
                    <HardHat className="w-4 h-4 shrink-0 text-amber-400" />
                    {!isCollapsed && <span>Thi công sửa chữa</span>}
                  </Link>
                )}
              </nav>
            </div>
          )}

          {/* GROUP 2: QUẢN LÝ NGHIỆP VỤ (ADMIN) */}
          {user?.role === 'ROLE_ADMIN' && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Quản lý nghiệp vụ
                </div>
              ) : (
                <div className="border-t border-[#243048] my-2" />
              )}
              <nav className="space-y-1">
                <Link
                  to="/reports"
                  onClick={closeMobile}
                  className={navItemClass('/reports')}
                  title="Danh sách báo cáo sự cố mặt đường toàn quốc"
                >
                  <FileText className="w-4 h-4 shrink-0 text-blue-400" />
                  {!isCollapsed && <span>Báo cáo sự cố</span>}
                </Link>

                <Link
                  to="/inspection-tasks"
                  onClick={closeMobile}
                  className={navItemClass('/inspection-tasks')}
                  title="Khảo sát đo đạc hiện trường"
                >
                  <Compass className="w-4 h-4 shrink-0 text-teal-400" />
                  {!isCollapsed && <span>Khảo sát hiện trường</span>}
                </Link>

                <Link
                  to="/construction-tasks"
                  onClick={closeMobile}
                  className={navItemClass('/construction-tasks')}
                  title="Thi công sửa chữa & Nghiệm thu"
                >
                  <HardHat className="w-4 h-4 shrink-0 text-amber-400" />
                  {!isCollapsed && <span>Thi công sửa chữa</span>}
                </Link>

                <Link
                  to="/dispatch"
                  onClick={closeMobile}
                  className={navItemClass('/dispatch')}
                  title="Hàng đợi điều phối & duyệt phương án"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
                  {!isCollapsed && <span>Điều phối & Phân công</span>}
                </Link>
              </nav>
            </div>
          )}

          {/* GROUP 3: GIÁM SÁT & QUẢN TRỊ (ADMIN) */}
          {user?.role === 'ROLE_ADMIN' && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Giám sát & Quản trị
                </div>
              ) : (
                <div className="border-t border-[#243048] my-2" />
              )}
              <nav className="space-y-1">
                <Link
                  to="/admin/teams"
                  onClick={closeMobile}
                  className={navItemClass('/admin/teams')}
                  title="Quản lý mạng lưới tổ đội chuyên trách & nhân sự toàn quốc"
                >
                  <Users className="w-4 h-4 shrink-0 text-sky-400" />
                  {!isCollapsed && <span>Tổ đội & Nhân sự</span>}
                </Link>

                <Link
                  to="/admin/users"
                  onClick={closeMobile}
                  className={navItemClass('/admin/users')}
                  title="Quản lý toàn bộ người dùng và phân quyền RBAC"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                  {!isCollapsed && <span>Người dùng & Phân quyền</span>}
                </Link>

                <Link
                  to="/analytics"
                  onClick={closeMobile}
                  className={navItemClass('/analytics')}
                  title="Báo cáo phân tích KPI & Hiệu suất"
                >
                  <BarChart3 className="w-4 h-4 shrink-0 text-indigo-400" />
                  {!isCollapsed && <span>Báo cáo KPI & Phân tích</span>}
                </Link>

                <Link
                  to="/admin/settings"
                  onClick={closeMobile}
                  className={navItemClass('/admin/settings')}
                  title="Cài đặt hệ thống, tham số AI Vision và cấu hình SLA"
                >
                  <Settings className="w-4 h-4 shrink-0 text-slate-300 group-hover:rotate-45 transition-transform duration-200" />
                  {!isCollapsed && <span>Cài đặt hệ thống</span>}
                </Link>
              </nav>
            </div>
          )}

          {/* GROUP 4: DỊCH VỤ DÀNH RIÊNG CHO CÔNG DÂN (ROLE_CITIZEN HOẶC KHÁCH) */}
          {(!user || user.role === 'ROLE_CITIZEN') && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Dịch vụ công dân
                </div>
              ) : (
                <div className="border-t border-[#243048] my-2" />
              )}
              <nav className="space-y-1">
                {/* 1. Phản ánh của tôi */}
                <Link
                  to="/my-reports"
                  onClick={closeMobile}
                  className={navItemClass('/my-reports')}
                  title="Danh sách và tiến độ các phản ánh của tôi"
                >
                  <ClipboardList className="w-4 h-4 shrink-0 text-emerald-400" />
                  {!isCollapsed && <span>Phản ánh của tôi</span>}
                </Link>

                {/* 2. Thông báo */}
                <Link
                  to="/notifications"
                  onClick={closeMobile}
                  className={navItemClass('/notifications')}
                  title="Trung tâm thông báo & Cảnh báo an toàn"
                >
                  <div className="relative shrink-0">
                    <Bell className="w-4 h-4 text-rose-400" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    )}
                  </div>
                  {!isCollapsed && (
                    <div className="flex items-center justify-between flex-1">
                      <span>Thông báo</span>
                      {unreadCount > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-500 text-white">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </div>
                  )}
                </Link>

                {/* 3. Phản hồi & đánh giá */}
                <Link
                  to="/feedback"
                  onClick={closeMobile}
                  className={navItemClass('/feedback')}
                  title="Nghiệm thu mặt đường & Đánh giá chất lượng phục vụ"
                >
                  <MessageSquareHeart className="w-4 h-4 shrink-0 text-sky-400" />
                  {!isCollapsed && <span>Phản hồi & đánh giá</span>}
                </Link>

                {/* 4. Bảng vinh danh */}
                <Link
                  to="/leaderboard"
                  onClick={closeMobile}
                  className={navItemClass('/leaderboard')}
                  title="Bảng vinh danh công dân đóng góp tích cực cho thành phố"
                >
                  <Trophy className="w-4 h-4 shrink-0 text-amber-400" />
                  {!isCollapsed && <span>Bảng vinh danh</span>}
                </Link>

                {/* 5. Cẩm nang chụp ảnh */}
                <Link
                  to="/photo-guide"
                  onClick={closeMobile}
                  className={navItemClass('/photo-guide')}
                  title="Cẩm nang chụp ảnh hiện trường chuẩn AI"
                >
                  <BookOpen className="w-4 h-4 shrink-0 text-cyan-400" />
                  {!isCollapsed && <span>Cẩm nang chụp ảnh</span>}
                </Link>
              </nav>
            </div>
          )}
        </div>

        {/* 3. Chân Sidebar: Tài khoản cá nhân */}
        <div className="p-3 border-t border-[#243048]">
          <button
            type="button"
            onClick={() => {
              if (user) {
                setIsProfileModalOpen(true);
              } else {
                setIsAuthModalOpen(true);
              }
            }}
            className={`w-full flex items-center justify-between p-2 rounded-xl text-slate-300 hover:text-white hover:bg-[#25324d] transition-colors cursor-pointer group ${
              isCollapsed ? 'justify-center' : ''
            }`}
            title="Tài khoản cá nhân & Cài đặt"
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 group-hover:text-white group-hover:border-slate-500 transition-colors shrink-0">
                <User className="w-4 h-4" />
              </div>
              {!isCollapsed && (
                <div className="flex flex-col text-left overflow-hidden">
                  <span className="text-xs font-semibold text-slate-200 truncate group-hover:text-white">
                    {user?.fullName || 'Tài khoản cá nhân'}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate">
                    {user?.role === 'ROLE_ADMIN'
                      ? 'Quản trị viên'
                      : user?.role === 'ROLE_STAFF'
                      ? 'Kỹ thuật viên'
                      : user?.role === 'ROLE_CITIZEN'
                      ? 'Công dân đô thị'
                      : 'Đăng nhập / Đăng ký'}
                  </span>
                </div>
              )}
            </div>
            {!isCollapsed && (
              <Settings className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:rotate-45 transition-transform duration-200 shrink-0 ml-2" />
            )}
          </button>
        </div>
      </aside>

      {/* Modal Đăng nhập / Đăng ký khi chưa có tài khoản */}
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />

      {/* Popover / Modal thông tin tài khoản cá nhân khi đã đăng nhập */}
      {isProfileModalOpen && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-sm w-full overflow-hidden">
            {/* Header */}
            <div className="p-5 bg-gradient-to-br from-slate-900 to-blue-950 text-white relative">
              <button
                onClick={() => setIsProfileModalOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white font-bold text-lg flex items-center justify-center shadow-lg shadow-blue-500/30">
                  {user.fullName?.charAt(0) || 'U'}
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">{user.fullName}</h3>
                  <p className="text-xs text-slate-300 font-mono">{user.email}</p>
                  <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/30 text-blue-200 border border-blue-400/30">
                    {user.role === 'ROLE_ADMIN'
                      ? 'Quản trị viên Ban QL'
                      : user.role === 'ROLE_STAFF'
                      ? 'Kỹ thuật viên hiện trường'
                      : 'Công dân giám sát đô thị'}
                  </span>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs">
              {/* Điểm uy tín cho công dân */}
              {user.role === 'ROLE_CITIZEN' && (
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-amber-900 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-600" />
                    <div>
                      <span className="font-bold block">Điểm uy tín công dân:</span>
                      <span className="text-[11px] text-amber-700">Đóng góp tích cực cho thành phố</span>
                    </div>
                  </div>
                  <span className="text-lg font-mono font-extrabold text-amber-600">
                    {user.reputationScore ?? 50}
                  </span>
                </div>
              )}

              {/* Chuyển nhanh tài khoản demo 1-Click */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Chuyển nhanh tài khoản (1-Click)
                </span>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      switchRoleWithCredentials('citizen.an@gmail.com');
                      setIsProfileModalOpen(false);
                    }}
                    className={`p-2 rounded-xl text-left border font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                      user.role === 'ROLE_CITIZEN'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <span>👤 Dân (An)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      switchRoleWithCredentials('admin@roadcare.gov.vn');
                      setIsProfileModalOpen(false);
                    }}
                    className={`p-2 rounded-xl text-left border font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                      user.role === 'ROLE_ADMIN'
                        ? 'bg-rose-50 border-rose-300 text-rose-800 font-bold'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <span>👑 Admin</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      switchRoleWithCredentials('ks.hanoi.1@roadcare.gov.vn');
                      setIsProfileModalOpen(false);
                    }}
                    className={`p-2 rounded-xl text-left border font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                      user.email?.includes('ks.') || user.teamType === 'INSPECTION'
                        ? 'bg-sky-50 border-sky-300 text-sky-800 font-bold'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <span>🧭 Khảo sát</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      switchRoleWithCredentials('tc.hanoi.1@roadcare.gov.vn');
                      setIsProfileModalOpen(false);
                    }}
                    className={`p-2 rounded-xl text-left border font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                      user.email?.includes('tc.') || user.teamType === 'CONSTRUCTION'
                        ? 'bg-amber-50 border-amber-300 text-amber-800 font-bold'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <span>👷 Thi công</span>
                  </button>
                </div>
              </div>

              {/* Nút Đăng xuất */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileModalOpen(false);
                    setIsAuthModalOpen(true);
                  }}
                  className="text-xs text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                >
                  Đăng nhập tài khoản khác
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setIsProfileModalOpen(false);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
