import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AdminAnalyticsResponse, Incident, Team, User } from '../../types';
import { StatCard } from '../ui/StatCard';
import { StatusBadge } from '../StatusBadge';
import { DonutChart, DonutSegment } from '../charts/DonutChart';
import { HorizontalBarChart, HorizontalBarItem } from '../charts/HorizontalBarChart';
import { RoleDashboardCharts } from '../charts/RoleDashboardCharts';
import { DashboardIncidentMap } from './DashboardIncidentMap';
import { DashboardNotificationCard } from './DashboardNotificationCard';
import {
  DateRangeFilter,
  SEVERITY_META,
  extractAreaLabel,
  filterIncidentsByDate,
  isOverdueIncident,
} from './dashboardUtils';
import {
  AlertTriangle,
  Clock,
  FileSearch,
  ShieldAlert,
  Truck,
  Users,
  Wrench,
  ArrowRight,
  ChevronRight,
} from 'lucide-react';

interface AdminDashboardProps {
  user: User;
  adminAnalytics: AdminAnalyticsResponse | null;
  incidents: Incident[];
  teams: Team[];
  dateRange: DateRangeFilter;
  loading: boolean;
}

const TEAM_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  AVAILABLE: { label: 'Sẵn sàng', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  BUSY: { label: 'Đang làm việc', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  OVERLOADED: { label: 'Nhiều việc', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  INACTIVE: { label: 'Tạm ngưng', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  adminAnalytics,
  incidents,
  teams,
  dateRange,
  loading,
}) => {
  const filteredIncidents = useMemo(
    () => filterIncidentsByDate(incidents, dateRange),
    [incidents, dateRange]
  );

  const summary = useMemo(() => {
    const source = filteredIncidents;
    const total = dateRange === 'ALL' && adminAnalytics?.totalIncidents
      ? Math.max(adminAnalytics.totalIncidents, source.length)
      : source.length;
    const waitingVerify = source.filter((i) =>
      ['SUBMITTED', 'AI_ANALYZED'].includes(i.status)
    ).length;
    const unassigned = source.filter((i) =>
      ['VERIFIED', 'INSPECTED'].includes(i.status)
    ).length;
    const inProgress = source.filter((i) =>
      [
        'INSPECTION_ASSIGNED',
        'INSPECTING',
        'ASSIGNED',
        'IN_PROGRESS',
        'PENDING_ACCEPTANCE',
        'PENDING_INSPECTION',
        'REWORK_REQUIRED',
      ].includes(i.status)
    ).length;
    const severe = source.filter(
      (i) =>
        (i.severity === 'CRITICAL' || i.severity === 'HIGH') &&
        !['RESOLVED', 'CLOSED', 'REJECTED'].includes(i.status)
    ).length;
    const overdue = source.filter((i) => isOverdueIncident(i)).length;

    return { total, waitingVerify, unassigned, inProgress, severe, overdue };
  }, [filteredIncidents, dateRange, adminAnalytics?.totalIncidents]);

  // Biểu đồ theo mức độ nghiêm trọng
  const severitySegments = useMemo<DonutSegment[]>(() => {
    const counts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const item of filteredIncidents) {
      const key = item.severity || 'MEDIUM';
      counts[key] = (counts[key] || 0) + 1;
    }
    return (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((key) => ({
      id: key,
      label: SEVERITY_META[key].label,
      value: counts[key] || 0,
      color: SEVERITY_META[key].color,
      dotClass: SEVERITY_META[key].dotClass,
    }));
  }, [filteredIncidents]);

  // Biểu đồ theo địa bàn
  const areaBars = useMemo<HorizontalBarItem[]>(() => {
    const counts: Record<string, number> = {};
    for (const item of filteredIncidents) {
      const area = extractAreaLabel(item);
      counts[area] = (counts[area] || 0) + 1;
    }
    const palette = [
      'bg-blue-500',
      'bg-indigo-500',
      'bg-teal-500',
      'bg-amber-500',
      'bg-rose-500',
      'bg-slate-500',
    ];
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([area, count], idx) => ({
        id: area,
        label: area,
        value: count,
        barClass: palette[idx % palette.length],
        to: '/reports',
      }));
  }, [filteredIncidents]);

  // Danh sách sự cố cần điều phối ngay
  const urgentDispatchList = useMemo(() => {
    const needActionStatuses = ['SUBMITTED', 'AI_ANALYZED', 'VERIFIED', 'INSPECTED', 'REWORK_REQUIRED'];
    const sevScore: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

    return incidents
      .filter((i) => needActionStatuses.includes(i.status) || isOverdueIncident(i))
      .sort((a, b) => {
        const aOverdue = isOverdueIncident(a) ? 1 : 0;
        const bOverdue = isOverdueIncident(b) ? 1 : 0;
        if (aOverdue !== bOverdue) return bOverdue - aOverdue;
        return (sevScore[b.severity || 'MEDIUM'] || 0) - (sevScore[a.severity || 'MEDIUM'] || 0);
      })
      .slice(0, 6);
  }, [incidents]);

  const activeTeamsSummary = useMemo(() => {
    const active = teams.filter((t) => t.isActive !== false);
    const available = active.filter((t) => t.availabilityStatus === 'AVAILABLE').length;
    const busy = active.filter((t) => t.availabilityStatus === 'BUSY').length;
    const overloaded = active.filter((t) => t.availabilityStatus === 'OVERLOADED').length;
    return { total: active.length, available, busy, overloaded };
  }, [teams]);

  return (
    <div className="flex flex-col gap-5">
      {/* 6 chỉ số tổng quan toàn hệ thống (3x2 gọn gàng ở 1280px, 6 cột ở >= 1536px) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3.5">
        <StatCard
          label="Tổng sự cố"
          value={loading ? '...' : `${summary.total}`}
          icon={<AlertTriangle className="w-5 h-5" />}
          iconWrapperClassName="bg-blue-50 text-blue-600"
        />
        <StatCard
          label="Chờ xác minh"
          value={loading ? '...' : `${summary.waitingVerify}`}
          icon={<FileSearch className="w-5 h-5" />}
          iconWrapperClassName="bg-sky-50 text-sky-600"
        />
        <StatCard
          label="Chưa phân công"
          value={loading ? '...' : `${summary.unassigned}`}
          icon={<ShieldAlert className="w-5 h-5" />}
          iconWrapperClassName="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Đang xử lý"
          value={loading ? '...' : `${summary.inProgress}`}
          icon={<Wrench className="w-5 h-5" />}
          iconWrapperClassName="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Mức nghiêm trọng"
          value={loading ? '...' : `${summary.severe}`}
          icon={<AlertTriangle className="w-5 h-5" />}
          iconWrapperClassName={summary.severe > 0 ? 'bg-orange-50 text-orange-600' : 'bg-slate-100 text-slate-600'}
        />
        <StatCard
          label="Quá hạn xử lý"
          value={loading ? '...' : `${summary.overdue}`}
          icon={<Clock className="w-5 h-5" />}
          iconWrapperClassName={summary.overdue > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}
        />
      </section>

      {/* Bản đồ phân bố sự cố + Sự cố cần điều phối ngay */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <DashboardIncidentMap
            title="Bản đồ phân bố sự cố"
            subtitle="Theo dõi điểm hư hỏng toàn hệ thống theo mức độ nghiêm trọng"
            incidents={filteredIncidents}
            emptyText="Chưa có sự cố nào có tọa độ trong khoảng thời gian đã chọn."
            heightClassName="h-80"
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
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Sự cố cần điều phối ngay</h3>
              <p className="text-xs text-slate-500 mt-0.5">Ưu tiên hồ sơ chờ duyệt, chưa giao đội hoặc quá hạn</p>
            </div>
            <Link
              to="/dispatch"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5 shrink-0"
            >
              <span>Hàng đợi</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {urgentDispatchList.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-200 p-6">
              Không có sự cố nào đang chờ điều phối gấp.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {urgentDispatchList.map((item) => {
                const sev = SEVERITY_META[item.severity || 'MEDIUM'] || SEVERITY_META.MEDIUM;
                const overdue = isOverdueIncident(item);
                return (
                  <Link
                    key={item.id}
                    to={`/incidents/${item.id}`}
                    className="py-2.5 px-2.5 -mx-2.5 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[11px] font-bold text-blue-700">{item.ticketCode}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${sev.badgeClass}`}>
                          {sev.label}
                        </span>
                        {overdue && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-semibold">
                            Quá hạn
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 line-clamp-1 mt-0.5">
                        {item.title}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={item.status} />
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Biểu đồ mức độ nghiêm trọng + Biểu đồ theo địa bàn */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <DonutChart
            title="Phân bố theo mức độ nghiêm trọng"
            subtitle="Tỷ lệ sự cố theo từng mức độ khẩn cấp"
            centerLabel="Tổng sự cố"
            centerValue={filteredIncidents.length}
            segments={severitySegments}
          />
        </div>
        <div className="lg:col-span-7">
          <HorizontalBarChart
            title="Phân bố sự cố theo địa bàn"
            subtitle="Các khu vực có nhiều phản ánh nhất trong khoảng thời gian đã chọn"
            items={areaBars}
            emptyText="Chưa có dữ liệu địa bàn."
          />
        </div>
      </section>

      {/* Biểu đồ tiến trình & xu hướng hiện có */}
      <RoleDashboardCharts
        user={user}
        adminAnalytics={adminAnalytics}
        staffTasks={[]}
        myReports={[]}
        publicIncidents={[]}
        loading={loading}
      />

      {/* Tình trạng hoạt động các đội + Thông báo hệ thống */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Tình trạng hoạt động & hiệu suất các đội ({activeTeamsSummary.total})
                </h3>
                <p className="text-xs text-slate-500">
                  {activeTeamsSummary.available} sẵn sàng • {activeTeamsSummary.busy} đang làm việc • {activeTeamsSummary.overloaded} nhiều việc
                </p>
              </div>
            </div>
            <Link
              to="/admin/teams"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5"
            >
              <span>Quản lý đội ngũ</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {teams.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Chưa có dữ liệu tổ đội.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {teams.slice(0, 6).map((team) => {
                const statusMeta =
                  TEAM_STATUS_BADGE[team.availabilityStatus || 'AVAILABLE'] || TEAM_STATUS_BADGE.AVAILABLE;
                return (
                  <div
                    key={team.id}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 line-clamp-1">{team.name}</div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {team.zoneName || 'Chưa gắn khu vực'} • {team.teamType === 'INSPECTION' ? 'Khảo sát' : 'Thi công'}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1.5 border-t border-slate-200/70">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-slate-400" />
                        {team.memberCount} người
                      </span>
                      <span className="font-semibold text-slate-800">{team.activeTaskCount} việc đang xử lý</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <DashboardNotificationCard
            title="Thông báo hệ thống"
            emptyText="Chưa có thông báo mới."
          />
        </div>
      </section>
    </div>
  );
};
