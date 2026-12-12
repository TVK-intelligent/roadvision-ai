import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { incidentApi } from '../services/incidentApi';
import { useAuth } from '../context/AuthContext';
import { AdminAnalyticsResponse, Incident, Team } from '../types';
import {
  canAccessConstruction,
  canAccessInspection,
  getRoleVisualMeta,
  getStaffTeamScope,
  TASKS_UPDATED_EVENT,
} from '../utils/roleHelpers';
import { StatCard } from '../components/ui/StatCard';
import { RoleDashboardCharts } from '../components/charts/RoleDashboardCharts';
import { CitizenDashboard } from '../components/dashboard/CitizenDashboard';
import { StaffDashboard } from '../components/dashboard/StaffDashboard';
import { AdminDashboard } from '../components/dashboard/AdminDashboard';
import { DashboardIncidentMap } from '../components/dashboard/DashboardIncidentMap';
import { IncidentTypeMotionPreview } from '../components/IncidentTypeMotionPreview';
import { JourneySevenStepsShowcase } from '../components/JourneySevenStepsShowcase';
import { DATE_RANGE_OPTIONS, DateRangeFilter } from '../components/dashboard/dashboardUtils';
import {
  AlertTriangle,
  Clock,
  Truck,
  CheckCircle2,
  ArrowRight,
  Map,
  ShieldAlert,
  FileText,
  ChevronRight,
  AlertCircle,
  Activity,
  Droplets,
  Box,
  Compass,
  HardHat,
  BarChart3,
  PlusCircle,
  Search,
  Users,
  Calendar,
} from 'lucide-react';

function useRevealOnScroll<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return { ref, visible };
}

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const typesReveal = useRevealOnScroll<HTMLElement>();
  const [dateRange, setDateRange] = useState<DateRangeFilter>('30D');
  const [stats, setStats] = useState<Record<string, any> | null>(null);
  const [staffTasks, setStaffTasks] = useState<Incident[]>([]);
  const [myTeam, setMyTeam] = useState<Team | null>(null);
  const [adminAnalytics, setAdminAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [adminIncidents, setAdminIncidents] = useState<Incident[]>([]);
  const [adminTeams, setAdminTeams] = useState<Team[]>([]);
  const [myReports, setMyReports] = useState<Incident[]>([]);
  const [publicIncidents, setPublicIncidents] = useState<Incident[]>([]);
  const [dashboardLoading, setDashboardLoading] = useState<boolean>(false);

  const roleMeta = getRoleVisualMeta(user);
  const staffScope = getStaffTeamScope(user);
  const showInspection = canAccessInspection(user);
  const showConstruction = canAccessConstruction(user);

  useEffect(() => {
    incidentApi
      .getPublicStats()
      .then((res) => setStats(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadRoleData = () => {
      setDashboardLoading(true);
      if (user?.role === 'ROLE_ADMIN') {
        Promise.all([
          incidentApi.getAdminAnalytics({ timeframe: '30d', district: 'ALL' }).catch(() => null),
          incidentApi.fetchAllIncidents().catch(() => null),
          incidentApi.getTeams().catch(() => null),
        ])
          .then(([analyticsRes, incidentsList, teamsRes]) => {
            if (cancelled) return;
            if (analyticsRes?.data) setAdminAnalytics(analyticsRes.data);
            if (Array.isArray(incidentsList)) setAdminIncidents(incidentsList);
            if (teamsRes?.data) setAdminTeams(teamsRes.data);
          })
          .finally(() => {
            if (!cancelled) setDashboardLoading(false);
          });
      } else if (user?.role === 'ROLE_STAFF') {
        Promise.all([
          incidentApi.fetchAllAssignedToMe().catch(() => null),
          incidentApi.getMyTeam().catch(() => null),
        ])
          .then(([tasksList, teamRes]) => {
            if (cancelled) return;
            if (Array.isArray(tasksList)) setStaffTasks(tasksList);
            setMyTeam(teamRes?.data || null);
          })
          .finally(() => {
            if (!cancelled) setDashboardLoading(false);
          });
      } else if (user?.role === 'ROLE_CITIZEN') {
        incidentApi
          .fetchAllMyReports()
          .then((list) => {
            if (!cancelled && Array.isArray(list)) {
              setMyReports(list);
            }
          })
          .catch(() => {})
          .finally(() => {
            if (!cancelled) setDashboardLoading(false);
          });
      } else {
        incidentApi
          .getPublicMapIncidents()
          .then((res) => {
            if (!cancelled && Array.isArray(res.data)) {
              setPublicIncidents(res.data);
            }
          })
          .catch(() => {})
          .finally(() => {
            if (!cancelled) setDashboardLoading(false);
          });
      }
    };

    loadRoleData();
    window.addEventListener(TASKS_UPDATED_EVENT, loadRoleData);
    return () => {
      cancelled = true;
      window.removeEventListener(TASKS_UPDATED_EVENT, loadRoleData);
    };
  }, [user?.id, user?.role]);

  return (
    <div className="flex flex-col gap-6 pb-16">
      {/* Common Dashboard Header: Ngữ cảnh vai trò + Hành động nhanh + Bộ lọc thời gian */}
      <section className="rounded-xl bg-white p-6 md:p-7 border border-slate-200/90 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div className="max-w-3xl flex flex-col gap-3">
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-semibold self-start ${roleMeta.badgeClass}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${roleMeta.dotClass}`} />
              <span>
                {user
                  ? `${roleMeta.roleLabel}${user.teamName ? ` • ${user.teamName}` : ''}`
                  : 'Hệ thống Tiếp nhận & Xử lý Sự cố Đường bộ'}
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
              {user?.role === 'ROLE_STAFF'
                ? staffScope === 'CONSTRUCTION'
                  ? 'Bảng công việc đội thi công'
                  : 'Bảng công việc đội khảo sát'
                : user?.role === 'ROLE_ADMIN'
                ? 'Tổng quan điều phối & xử lý sự cố'
                : user?.role === 'ROLE_CITIZEN'
                ? `Xin chào, ${user.fullName}`
                : 'Cùng chung tay giữ gìn mặt đường an toàn, thông thoáng'}
            </h1>

            <p className="text-sm text-slate-600 leading-relaxed">
              {user?.role === 'ROLE_STAFF'
                ? 'Xem nhanh các công việc được giao hôm nay, nhiệm vụ ưu tiên và vị trí các điểm cần xử lý của đội.'
                : user?.role === 'ROLE_ADMIN'
                ? 'Theo dõi toàn bộ sự cố trên hệ thống, phát hiện điểm nóng, kiểm tra tình trạng các đội và điều phối kịp thời.'
                : user?.role === 'ROLE_CITIZEN'
                ? 'Theo dõi các phản ánh bạn đã gửi, kiểm tra vị trí trên bản đồ và gửi báo cáo mới khi thấy đường hư hỏng.'
                : 'Chụp ảnh ổ gà, vết nứt hay điểm ngập và gửi nhanh vị trí — hệ thống sẽ hỗ trợ nhận diện tự động và chuyển đến đội kỹ thuật xử lý kịp thời.'}
            </p>

            {/* Quick Actions theo vai trò */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {user?.role === 'ROLE_ADMIN' && (
                <>
                  <Link
                    to="/dispatch"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-colors shadow-xs"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>Điều phối ngay</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/analytics"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors border border-slate-300"
                  >
                    <BarChart3 className="w-4 h-4 text-indigo-600" />
                    <span>Thống kê chi tiết</span>
                  </Link>
                  <Link
                    to="/admin/teams"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors border border-slate-300"
                  >
                    <Users className="w-4 h-4 text-slate-600" />
                    <span>Quản lý tổ đội</span>
                  </Link>
                </>
              )}

              {user?.role === 'ROLE_STAFF' && (
                <>
                  {showInspection && (
                    <Link
                      to="/inspection-tasks"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 transition-colors shadow-xs"
                    >
                      <Compass className="w-4 h-4" />
                      <span>Danh sách khảo sát</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                  {showConstruction && (
                    <Link
                      to="/construction-tasks"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 text-white font-semibold text-xs hover:bg-amber-700 transition-colors shadow-xs"
                    >
                      <HardHat className="w-4 h-4" />
                      <span>Danh sách thi công</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                  <Link
                    to="/my-team"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-indigo-50 text-indigo-700 font-semibold text-xs hover:bg-indigo-100 transition-colors border border-indigo-200"
                  >
                    <Users className="w-4 h-4" />
                    <span>Tổ đội của tôi</span>
                  </Link>
                  <Link
                    to="/reports"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors border border-slate-300"
                  >
                    <Search className="w-4 h-4 text-slate-500" />
                    <span>Tra cứu toàn tuyến</span>
                  </Link>
                </>
              )}

              {(!user || user.role === 'ROLE_CITIZEN') && (
                <>
                  <Link
                    to="/report"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-colors shadow-xs"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Gửi phản ánh mới</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  {user?.role === 'ROLE_CITIZEN' && (
                    <Link
                      to="/my-reports"
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-800 font-semibold text-xs hover:bg-slate-200 transition-colors border border-slate-200"
                    >
                      <FileText className="w-4 h-4 text-emerald-600" />
                      <span>Phản ánh của tôi</span>
                    </Link>
                  )}
                </>
              )}

              <Link
                to="/map"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors border border-slate-300"
              >
                <Map className="w-4 h-4 text-slate-500" />
                <span>Bản đồ sự cố</span>
              </Link>
            </div>
          </div>

          {/* Common Date Filter (Hiển thị khi đã đăng nhập) */}
          {user && (
            <div className="flex flex-col items-start xl:items-end gap-2 shrink-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Calendar className="w-3.5 h-3.5" />
                <span>Lọc dữ liệu theo thời gian</span>
              </div>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
                {DATE_RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDateRange(opt.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      dateRange === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Role-Based Dashboard Body */}
      {user?.role === 'ROLE_CITIZEN' && (
        <CitizenDashboard
          user={user}
          reports={myReports}
          dateRange={dateRange}
          loading={dashboardLoading}
        />
      )}

      {user?.role === 'ROLE_STAFF' && (
        <StaffDashboard
          user={user}
          tasks={staffTasks}
          myTeam={myTeam}
          dateRange={dateRange}
          loading={dashboardLoading}
        />
      )}

      {user?.role === 'ROLE_ADMIN' && (
        <AdminDashboard
          user={user}
          adminAnalytics={adminAnalytics}
          incidents={adminIncidents}
          teams={adminTeams}
          dateRange={dateRange}
          loading={dashboardLoading}
        />
      )}

      {/* Giao diện công khai cho khách chưa đăng nhập */}
      {!user && (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Sự cố đang xử lý"
              value={stats ? `${stats.inProgressCount ?? 0} điểm` : '---'}
              icon={<AlertTriangle className="w-5 h-5" />}
              iconWrapperClassName="bg-amber-50 text-amber-600"
            />
            <StatCard
              label="Tỷ lệ đã xử lý xong"
              value={stats ? `${stats.clearanceRatePercent ?? 0}%` : '---'}
              icon={<CheckCircle2 className="w-5 h-5" />}
              iconWrapperClassName="bg-blue-50 text-blue-600"
            />
            <StatCard
              label="Đội kỹ thuật đang hoạt động"
              value={stats ? `${stats.activeDispatches ?? 0} tổ đội` : '---'}
              icon={<Truck className="w-5 h-5" />}
              iconWrapperClassName="bg-slate-100 text-slate-600"
            />
            <StatCard
              label="Thời gian xử lý trung bình"
              value={stats?.meanResolutionSpeed || '---'}
              icon={<Clock className="w-5 h-5" />}
              iconWrapperClassName="bg-emerald-50 text-emerald-600"
            />
          </section>

          <DashboardIncidentMap
            title="Bản đồ các điểm hư hỏng đang theo dõi"
            subtitle="Nhấn vào từng điểm để xem tình trạng xử lý hiện tại"
            incidents={publicIncidents}
            focusVietnam
            headerAction={
              <Link
                to="/map"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5"
              >
                <span>Mở bản đồ đầy đủ</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }
          />

          <RoleDashboardCharts
            user={null}
            adminAnalytics={null}
            staffTasks={[]}
            myReports={[]}
            publicIncidents={publicIncidents}
            loading={dashboardLoading}
          />
        </>
      )}

      {/* Danh mục sự cố thường gặp & Quy trình 7 bước (giữ gọn ở trang chủ cho khách & người dân) */}
      {(!user || user.role === 'ROLE_CITIZEN') && (
        <>
          <section ref={typesReveal.ref} className="flex flex-col gap-4">
            <div
              className={`flex items-center justify-between transition-all duration-500 ease-out ${
                typesReveal.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
              }`}
            >
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Các loại sự cố mặt đường thường gặp
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hệ thống hỗ trợ nhận diện nhanh từ ảnh chụp để phân loại và ưu tiên xử lý
                </p>
              </div>
              <Link
                to="/map"
                className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                <span>Xem trên bản đồ</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  id: 'POTHOLE',
                  code: 'POTH-01',
                  title: 'Ổ gà, sụt lún',
                  desc: 'Mặt đường bong tróc, ổ gà, hố sụt lún hoặc hố ga mất nắp gây nguy hiểm cho phương tiện.',
                  icon: <AlertCircle className="w-5 h-5 text-rose-600" />,
                  badge: 'bg-rose-50 text-rose-700 border border-rose-200',
                  accentHover: 'hover:border-rose-200',
                },
                {
                  id: 'ROAD_CRACK',
                  code: 'CRK-02',
                  title: 'Vết nứt mặt đường',
                  desc: 'Đường bị nứt dài hoặc rạn nứt bề mặt, dễ bị nước thấm làm hư hỏng nặng hơn.',
                  icon: <Activity className="w-5 h-5 text-amber-600" />,
                  badge: 'bg-amber-50 text-amber-700 border border-amber-200',
                  accentHover: 'hover:border-amber-200',
                },
                {
                  id: 'ROAD_FLOODING',
                  code: 'FLD-03',
                  title: 'Điểm ngập úng',
                  desc: 'Nước đọng thành vũng lớn hoặc ngập sâu gây khó khăn cho người đi đường.',
                  icon: <Droplets className="w-5 h-5 text-blue-600" />,
                  badge: 'bg-blue-50 text-blue-700 border border-blue-200',
                  accentHover: 'hover:border-blue-200',
                },
                {
                  id: 'ROAD_OBSTACLE',
                  code: 'OBS-04',
                  title: 'Chướng ngại vật',
                  desc: 'Cây xanh gãy đổ, đất đá sạt lở, rào chắn/cọc tiêu, xác lốp xe hoặc vật cản rơi vãi chắn lòng đường.',
                  icon: <Box className="w-5 h-5 text-slate-600" />,
                  badge: 'bg-slate-100 text-slate-700 border border-slate-200',
                  accentHover: 'hover:border-slate-300',
                },
              ].map((item, idx) => (
                <Link
                  key={item.id}
                  to={`/map?category=${item.id}`}
                  style={{
                    transitionDelay: typesReveal.visible ? `${idx * 100}ms` : '0ms',
                    transitionTimingFunction: 'cubic-bezier(0.25, 1, 0.5, 1)',
                  }}
                  className={`group p-4 rounded-xl bg-white border border-slate-200/90 shadow-xs flex flex-col justify-between gap-3 transition-all duration-400 hover:-translate-y-1.5 hover:shadow-md ${item.accentHover} ${
                    typesReveal.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
                  }`}
                >
                  <IncidentTypeMotionPreview
                    type={item.id as 'POTHOLE' | 'ROAD_CRACK' | 'ROAD_FLOODING' | 'ROAD_OBSTACLE'}
                    active={typesReveal.visible}
                  />
                  <div className="flex items-center justify-between">
                    <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center transition-transform duration-300 group-hover:scale-110">
                      {item.icon}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2.5 w-2.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-500" />
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-medium ${item.badge}`}>
                        {item.code}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold text-sm text-slate-900 group-hover:text-blue-700 transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{item.desc}</p>
                  </div>
                  <div className="pt-1 flex items-center justify-end">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold opacity-80 group-hover:opacity-100 group-hover:bg-blue-600 group-hover:text-white transition-all duration-200">
                      <span>Xem chi tiết</span>
                      <ArrowRight className="w-3 h-3 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <JourneySevenStepsShowcase />
        </>
      )}
    </div>
  );
};
