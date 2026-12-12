import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { incidentApi } from '../services/incidentApi';
import { Incident } from '../types';
import { AuthModal } from './AuthModal';
import {
  canAccessConstruction,
  canAccessInspection,
  getRoleVisualMeta,
  TASKS_UPDATED_EVENT,
} from '../utils/roleHelpers';
import {
  Shield,
  LayoutDashboard,
  Map,
  PlusCircle,
  FileText,
  Compass,
  HardHat,
  ShieldAlert,
  BarChart3,
  Users,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Trophy,
  BookOpen,
  Settings,
  ClipboardList,
  Bell,
  MessageSquareHeart,
  LogOut,
  LogIn,
  Search,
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
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [staffTasks, setStaffTasks] = useState<Incident[]>([]);

  const roleMeta = getRoleVisualMeta(user);
  const showInspection = canAccessInspection(user);
  const showConstruction = canAccessConstruction(user);

  // Tải nhẹ số liệu công việc thực địa cho STAFF để hiển thị badge đếm trực quan trên Sidebar
  useEffect(() => {
    if (user?.role !== 'ROLE_STAFF') {
      setStaffTasks([]);
      return;
    }

    let cancelled = false;
    const loadStaffCounts = () => {
      incidentApi
        .getAssignedToMe(0, 100)
        .then((res) => {
          if (!cancelled && res.data?.content) {
            setStaffTasks(res.data.content);
          }
        })
        .catch(() => {
          // Bỏ qua lỗi ngầm để không ảnh hưởng điều hướng
        });
    };

    loadStaffCounts();
    window.addEventListener(TASKS_UPDATED_EVENT, loadStaffCounts);

    return () => {
      cancelled = true;
      window.removeEventListener(TASKS_UPDATED_EVENT, loadStaffCounts);
    };
  }, [user?.id, user?.role, user?.teamId]);

  const staffCounters = useMemo(() => {
    const inspectionList = staffTasks.filter((i) => {
      const hasInsp =
        ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED'].includes(i.status) ||
        Boolean(i.inspection && (i.inspection.confirmedCategory != null || i.inspection.inspectionStatus === 'APPROVED'));
      if (!hasInsp) return false;
      if (user?.teamId && i.inspectionTeamId && i.inspectionTeamId !== user.teamId) return false;
      return true;
    });

    const constructionList = staffTasks.filter((i) => {
      const isConstr = [
        'ASSIGNED',
        'IN_PROGRESS',
        'PENDING_ACCEPTANCE',
        'PENDING_INSPECTION',
        'REWORK_REQUIRED',
        'RESOLVED',
        'CLOSED',
      ].includes(i.status);
      if (!isConstr) return false;
      if (user?.teamId && i.assignedTeamId && i.assignedTeamId !== user.teamId) return false;
      return true;
    });

    const now = Date.now();
    const inspAssigned = inspectionList.filter((t) => t.status === 'INSPECTION_ASSIGNED').length;
    const inspWorking = inspectionList.filter((t) => t.status === 'INSPECTING').length;
    const inspWaitingApproval = inspectionList.filter(
      (t) =>
        t.status === 'INSPECTED' ||
        (!['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION', 'REWORK_REQUIRED', 'RESOLVED', 'CLOSED', 'REJECTED'].includes(t.status) &&
          Boolean(t.inspection && t.inspection.confirmedCategory != null))
    ).length;

    const constrWorking = constructionList.filter((t) => ['ASSIGNED', 'IN_PROGRESS'].includes(t.status)).length;
    const constrOverdue = constructionList.filter(
      (t) =>
        Boolean(t.plannedDeadline) &&
        now > new Date(t.plannedDeadline!).getTime() &&
        ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(t.status)
    ).length;
    const constrRework = constructionList.filter((t) => t.status === 'REWORK_REQUIRED').length;
    const constrPendingAccept = constructionList.filter((t) =>
      ['PENDING_ACCEPTANCE', 'PENDING_INSPECTION'].includes(t.status)
    ).length;

    return {
      inspActiveTotal: inspAssigned + inspWorking,
      inspAssigned,
      inspWorking,
      inspWaitingApproval,
      constrActiveTotal: constrWorking + constrRework,
      constrWorking,
      constrOverdue,
      constrRework,
      constrPendingAccept,
    };
  }, [staffTasks, user?.teamId]);

  const currentFilterParam = useMemo(() => {
    return new URLSearchParams(location.search).get('filter');
  }, [location.search]);

  const isActive = (path: string, exactFilter?: string) => {
    if (path === '/') return location.pathname === '/';
    if (exactFilter !== undefined) {
      return location.pathname.startsWith(path) && currentFilterParam === exactFilter;
    }
    if (path === '/inspection-tasks' || path === '/construction-tasks') {
      return location.pathname.startsWith(path) && !currentFilterParam;
    }
    return location.pathname.startsWith(path);
  };

  const navItemClass = (active: boolean) => `
    flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 group relative
    ${
      active
        ? 'bg-blue-600 text-white font-semibold shadow-sm shadow-blue-500/25'
        : 'text-slate-300/90 hover:text-white hover:bg-[#24314a]'
    }
    ${isCollapsed ? 'justify-center px-2' : ''}
  `;

  const subItemClass = (active: boolean) => `
    flex items-center justify-between pl-8 pr-2.5 py-1.5 rounded-md text-xs transition-colors
    ${
      active
        ? 'bg-white/10 text-white font-semibold'
        : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
    }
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
          fixed top-0 bottom-0 left-0 z-40 bg-[#151e2e] border-r border-[#233049] flex flex-col transition-all duration-200 ease-in-out
          ${isCollapsed ? 'w-20' : 'w-64'}
          ${isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        {/* 1. Brand Logo Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#233049] shrink-0">
          <Link
            to="/"
            onClick={closeMobile}
            className={`flex items-center gap-2.5 overflow-hidden ${isCollapsed ? 'justify-center w-full' : ''}`}
            title="RoadVision - Phản ánh & sửa chữa đường bộ"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold shadow-md shadow-blue-500/30 shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-sm tracking-wide text-white uppercase font-mono leading-tight">
                  RoadVision
                </span>
                <span className="text-[10px] text-slate-400 font-medium tracking-tight truncate">
                  Bản đồ sự cố đường bộ
                </span>
              </div>
            )}
          </Link>

          {/* Nút thu gọn / mở rộng (Desktop) */}
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden md:flex w-7 h-7 rounded-md text-slate-400 hover:text-white hover:bg-[#24314a] items-center justify-center transition-colors cursor-pointer shrink-0"
            title={isCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* 2. Menu Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5 sidebar-scroll">
          {/* GROUP 1: TỔNG QUAN & BẢN ĐỒ */}
          <div>
            {!isCollapsed ? (
              <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Khám phá
              </div>
            ) : (
              <div className="h-1" />
            )}
            <nav className="space-y-1">
              <Link to="/" onClick={closeMobile} className={navItemClass(isActive('/'))} title="Trang chủ">
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>Trang chủ</span>}
              </Link>

              <Link to="/map" onClick={closeMobile} className={navItemClass(isActive('/map'))} title="Bản đồ sự cố">
                <Map className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>Bản đồ sự cố</span>}
              </Link>

              {user?.role !== 'ROLE_ADMIN' && (
                <Link
                  to="/report"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/report'))}
                  title={user?.role === 'ROLE_STAFF' ? 'Ghi nhận sự cố phát sinh khi tuần tra' : 'Báo sự cố hư hỏng đường'}
                >
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  {!isCollapsed && (
                    <span>{user?.role === 'ROLE_STAFF' ? 'Ghi nhận sự cố' : 'Báo sự cố'}</span>
                  )}
                </Link>
              )}
            </nav>
          </div>

          {/* GROUP 2: TÁC NGHIỆP HIỆN TRƯỜNG (DÀNH RIÊNG CHO STAFF) */}
          {user?.role === 'ROLE_STAFF' && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Công việc của đội
                </div>
              ) : (
                <div className="border-t border-[#233049] my-2" />
              )}
              <nav className="space-y-1">
                {showInspection && (
                  <div className="space-y-0.5">
                    <Link
                      to="/inspection-tasks"
                      onClick={closeMobile}
                      className={navItemClass(isActive('/inspection-tasks'))}
                      title="Nhiệm vụ khảo sát thực tế"
                    >
                      <Compass className="w-4 h-4 shrink-0 text-teal-400" />
                      {!isCollapsed && (
                        <div className="flex items-center justify-between flex-1 min-w-0">
                          <span className="truncate">Nhiệm vụ khảo sát</span>
                          {staffCounters.inspActiveTotal > 0 && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-teal-500/20 text-teal-300 text-[10px] font-bold font-mono leading-none">
                              {staffCounters.inspActiveTotal}
                            </span>
                          )}
                        </div>
                      )}
                    </Link>

                    {!isCollapsed && (
                      <div className="space-y-0.5 pt-0.5">
                        <Link
                          to="/inspection-tasks?filter=INSPECTION_ASSIGNED"
                          onClick={closeMobile}
                          className={subItemClass(isActive('/inspection-tasks', 'INSPECTION_ASSIGNED'))}
                        >
                          <span>Mới được giao</span>
                          <span className="font-mono text-[10px] text-slate-400">{staffCounters.inspAssigned}</span>
                        </Link>
                        <Link
                          to="/inspection-tasks?filter=INSPECTING"
                          onClick={closeMobile}
                          className={subItemClass(isActive('/inspection-tasks', 'INSPECTING'))}
                        >
                          <span>Đang khảo sát</span>
                          <span className="font-mono text-[10px] text-slate-400">{staffCounters.inspWorking}</span>
                        </Link>
                        <Link
                          to="/inspection-tasks?filter=INSPECTED"
                          onClick={closeMobile}
                          className={subItemClass(isActive('/inspection-tasks', 'INSPECTED'))}
                        >
                          <span>Chờ duyệt</span>
                          <span className="font-mono text-[10px] text-slate-400">{staffCounters.inspWaitingApproval}</span>
                        </Link>
                      </div>
                    )}
                  </div>
                )}

                {showConstruction && (
                  <div className="space-y-0.5">
                    <Link
                      to="/construction-tasks"
                      onClick={closeMobile}
                      className={navItemClass(isActive('/construction-tasks'))}
                      title="Nhiệm vụ thi công & hoàn thành"
                    >
                      <HardHat className="w-4 h-4 shrink-0 text-amber-400" />
                      {!isCollapsed && (
                        <div className="flex items-center justify-between flex-1 min-w-0">
                          <span className="truncate">Nhiệm vụ thi công</span>
                          {staffCounters.constrActiveTotal > 0 && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-bold font-mono leading-none">
                              {staffCounters.constrActiveTotal}
                            </span>
                          )}
                        </div>
                      )}
                    </Link>

                    {!isCollapsed && (
                      <div className="space-y-0.5 pt-0.5">
                        <Link
                          to="/construction-tasks?filter=IN_PROGRESS"
                          onClick={closeMobile}
                          className={subItemClass(isActive('/construction-tasks', 'IN_PROGRESS'))}
                        >
                          <span>Đang thi công</span>
                          <span className="font-mono text-[10px] text-slate-400">{staffCounters.constrWorking}</span>
                        </Link>
                        <Link
                          to="/construction-tasks?filter=REWORK_REQUIRED"
                          onClick={closeMobile}
                          className={subItemClass(isActive('/construction-tasks', 'REWORK_REQUIRED'))}
                        >
                          <span>Cần làm lại</span>
                          <span
                            className={`font-mono text-[10px] ${
                              staffCounters.constrRework > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'
                            }`}
                          >
                            {staffCounters.constrRework}
                          </span>
                        </Link>
                        <Link
                          to="/construction-tasks?filter=OVERDUE"
                          onClick={closeMobile}
                          className={subItemClass(isActive('/construction-tasks', 'OVERDUE'))}
                        >
                          <span>Quá hạn</span>
                          <span
                            className={`font-mono text-[10px] ${
                              staffCounters.constrOverdue > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'
                            }`}
                          >
                            {staffCounters.constrOverdue}
                          </span>
                        </Link>
                        <Link
                          to="/construction-tasks?filter=PENDING_ACCEPTANCE"
                          onClick={closeMobile}
                          className={subItemClass(isActive('/construction-tasks', 'PENDING_ACCEPTANCE'))}
                        >
                          <span>Chờ nghiệm thu</span>
                          <span className="font-mono text-[10px] text-slate-400">{staffCounters.constrPendingAccept}</span>
                        </Link>
                      </div>
                    )}
                  </div>
                )}

                <Link
                  to="/my-team"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/my-team'))}
                  title="Xem thông tin tổ đội và thành viên"
                >
                  <Users className="w-4 h-4 shrink-0 text-indigo-400" />
                  {!isCollapsed && <span>Tổ đội của tôi</span>}
                </Link>

                <Link
                  to="/reports"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/reports'))}
                  title="Xem danh sách tất cả sự cố"
                >
                  <Search className="w-4 h-4 shrink-0 text-sky-400" />
                  {!isCollapsed && <span>Danh sách sự cố</span>}
                </Link>

                <Link
                  to="/notifications"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/notifications'))}
                  title="Thông báo công việc & cảnh báo"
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
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white leading-none">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </div>
                  )}
                </Link>
              </nav>
            </div>
          )}

          {/* GROUP 2 (ADMIN): QUẢN LÝ NGHIỆP VỤ */}
          {user?.role === 'ROLE_ADMIN' && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Xử lý sự cố
                </div>
              ) : (
                <div className="border-t border-[#233049] my-2" />
              )}
              <nav className="space-y-1">
                <Link
                  to="/dispatch"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/dispatch'))}
                  title="Hàng đợi điều phối & duyệt phương án"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
                  {!isCollapsed && <span>Điều phối xử lý</span>}
                </Link>

                <Link
                  to="/reports"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/reports'))}
                  title="Danh sách tất cả sự cố"
                >
                  <FileText className="w-4 h-4 shrink-0 text-blue-400" />
                  {!isCollapsed && <span>Danh sách sự cố</span>}
                </Link>

                <Link
                  to="/inspection-tasks"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/inspection-tasks'))}
                  title="Theo dõi khảo sát thực tế"
                >
                  <Compass className="w-4 h-4 shrink-0 text-teal-400" />
                  {!isCollapsed && <span>Theo dõi khảo sát</span>}
                </Link>

                <Link
                  to="/construction-tasks"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/construction-tasks'))}
                  title="Theo dõi thi công & nghiệm thu"
                >
                  <HardHat className="w-4 h-4 shrink-0 text-amber-400" />
                  {!isCollapsed && <span>Theo dõi thi công</span>}
                </Link>

                <Link
                  to="/notifications"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/notifications'))}
                  title="Thông báo hệ thống"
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
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white leading-none">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </div>
                  )}
                </Link>
              </nav>
            </div>
          )}

          {/* GROUP 3 (ADMIN): GIÁM SÁT & QUẢN TRỊ */}
          {user?.role === 'ROLE_ADMIN' && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Quản trị hệ thống
                </div>
              ) : (
                <div className="border-t border-[#233049] my-2" />
              )}
              <nav className="space-y-1">
                <Link
                  to="/admin/teams"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/admin/teams'))}
                  title="Quản lý các đội sửa chữa & thành viên"
                >
                  <Users className="w-4 h-4 shrink-0 text-sky-400" />
                  {!isCollapsed && <span>Đội ngũ & Nhân sự</span>}
                </Link>

                <Link
                  to="/admin/users"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/admin/users'))}
                  title="Quản lý tài khoản và vai trò"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                  {!isCollapsed && <span>Tài khoản & Vai trò</span>}
                </Link>

                <Link
                  to="/analytics"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/analytics') || isActive('/admin/analytics'))}
                  title="Thống kê tình hình xử lý sự cố"
                >
                  <BarChart3 className="w-4 h-4 shrink-0 text-indigo-400" />
                  {!isCollapsed && <span>Thống kê & Báo cáo</span>}
                </Link>

                <Link
                  to="/admin/settings"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/admin/settings'))}
                  title="Cài đặt nhận diện ảnh và thời gian xử lý"
                >
                  <Settings className="w-4 h-4 shrink-0 text-slate-300 group-hover:rotate-45 transition-transform duration-200" />
                  {!isCollapsed && <span>Cài đặt hệ thống</span>}
                </Link>
              </nav>
            </div>
          )}

          {/* GROUP 4 (CITIZEN): DỊCH VỤ CÔNG DÂN */}
          {user?.role === 'ROLE_CITIZEN' && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Dành cho bạn
                </div>
              ) : (
                <div className="border-t border-[#233049] my-2" />
              )}
              <nav className="space-y-1">
                <Link
                  to="/my-reports"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/my-reports'))}
                  title="Xem tiến độ các phản ánh bạn đã gửi"
                >
                  <ClipboardList className="w-4 h-4 shrink-0 text-emerald-400" />
                  {!isCollapsed && <span>Phản ánh của tôi</span>}
                </Link>

                <Link
                  to="/notifications"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/notifications'))}
                  title="Thông báo cập nhật sự cố"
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
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white leading-none">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </div>
                  )}
                </Link>

                <Link
                  to="/feedback"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/feedback'))}
                  title="Đánh giá chất lượng sau khi đường được sửa"
                >
                  <MessageSquareHeart className="w-4 h-4 shrink-0 text-sky-400" />
                  {!isCollapsed && <span>Đánh giá sửa chữa</span>}
                </Link>
              </nav>
            </div>
          )}

          {/* GROUP 5: TÀI LIỆU & CỘNG ĐỒNG (Dùng chung cho Khách, Công dân và Kỹ thuật viên) */}
          {user?.role !== 'ROLE_ADMIN' && (
            <div>
              {!isCollapsed ? (
                <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  {user?.role === 'ROLE_STAFF' ? 'Hướng dẫn & Cộng đồng' : 'Cộng đồng & Hướng dẫn'}
                </div>
              ) : (
                <div className="border-t border-[#233049] my-2" />
              )}
              <nav className="space-y-1">
                <Link
                  to="/photo-guide"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/photo-guide'))}
                  title="Hướng dẫn chụp ảnh rõ nét để dễ nhận diện"
                >
                  <BookOpen className="w-4 h-4 shrink-0 text-cyan-400" />
                  {!isCollapsed && <span>Hướng dẫn chụp ảnh</span>}
                </Link>

                <Link
                  to="/leaderboard"
                  onClick={closeMobile}
                  className={navItemClass(isActive('/leaderboard'))}
                  title="Bảng xếp hạng người dân đóng góp tích cực"
                >
                  <Trophy className="w-4 h-4 shrink-0 text-amber-400" />
                  {!isCollapsed && <span>Bảng xếp hạng</span>}
                </Link>
              </nav>
            </div>
          )}
        </div>

        {/* 4. Chân Sidebar: Tài khoản gọn gàng (Không lặp Modal chuyển tài khoản) */}
        <div className="p-3 border-t border-[#233049] shrink-0">
          {user ? (
            <div className={`flex items-center gap-2 ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className={`flex items-center gap-2.5 p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-[#24314a] transition-colors cursor-pointer min-w-0 ${
                  isCollapsed ? 'justify-center' : 'flex-1 text-left'
                }`}
                title="Đổi tài khoản hoặc cập nhật phiên đăng nhập"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-300 font-bold text-xs flex items-center justify-center shrink-0">
                  {user.fullName?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                {!isCollapsed && (
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-slate-100 truncate">
                      {user.fullName}
                    </span>
                    <span className="text-[10px] text-slate-400 truncate">
                      {roleMeta.shortLabel}
                    </span>
                  </div>
                )}
              </button>

              {!isCollapsed && (
                <button
                  type="button"
                  onClick={logout}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                  title="Đăng xuất khỏi hệ thống"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className={`w-full flex items-center gap-2.5 p-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer ${
                isCollapsed ? 'justify-center' : 'justify-center'
              }`}
              title="Đăng nhập / Đăng ký"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              {!isCollapsed && <span>Đăng nhập / Đăng ký</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Modal Đăng nhập / Đổi tài khoản */}
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </>
  );
};
