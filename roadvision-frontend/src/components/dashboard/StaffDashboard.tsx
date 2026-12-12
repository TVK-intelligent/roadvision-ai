import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Incident, Team, User } from '../../types';
import { getDefaultWorkspaceRoute, getStaffTeamScope } from '../../utils/roleHelpers';
import { StatCard } from '../ui/StatCard';
import { StatusBadge } from '../StatusBadge';
import { RoleDashboardCharts } from '../charts/RoleDashboardCharts';
import { DashboardIncidentMap } from './DashboardIncidentMap';
import { DashboardNotificationCard } from './DashboardNotificationCard';
import {
  DateRangeFilter,
  SEVERITY_META,
  filterIncidentsByDate,
  isOverdueIncident,
  isTodayIso,
} from './dashboardUtils';
import {
  ClipboardList,
  Clock,
  Wrench,
  AlertTriangle,
  Calendar,
  ArrowRight,
  Users,
  MapPin,
} from 'lucide-react';

interface StaffDashboardProps {
  user: User;
  tasks: Incident[];
  myTeam: Team | null;
  dateRange: DateRangeFilter;
  loading: boolean;
}

export const StaffDashboard: React.FC<StaffDashboardProps> = ({
  user,
  tasks,
  myTeam,
  dateRange,
  loading,
}) => {
  const staffScope = getStaffTeamScope(user);
  const defaultWorkspace = getDefaultWorkspaceRoute(user);

  const teamScopedTasks = useMemo(() => {
    return tasks.filter((item) => {
      if (staffScope === 'CONSTRUCTION') {
        const isConstr = [
          'ASSIGNED',
          'IN_PROGRESS',
          'PENDING_ACCEPTANCE',
          'PENDING_INSPECTION',
          'REWORK_REQUIRED',
          'RESOLVED',
          'CLOSED',
        ].includes(item.status);
        if (!isConstr) return false;
        if (user.teamId && item.assignedTeamId && item.assignedTeamId !== user.teamId) return false;
        return true;
      }

      const isInsp =
        ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED'].includes(item.status) ||
        Boolean(item.inspection && (item.inspection.confirmedCategory != null || item.inspection.inspectionStatus === 'APPROVED'));
      if (!isInsp) return false;
      if (user.teamId && item.inspectionTeamId && item.inspectionTeamId !== user.teamId) return false;
      return true;
    });
  }, [tasks, staffScope, user.teamId]);

  const filteredTasks = useMemo(
    () => filterIncidentsByDate(teamScopedTasks, dateRange),
    [teamScopedTasks, dateRange]
  );

  const summary = useMemo(() => {
    if (staffScope === 'CONSTRUCTION') {
      const totalAssigned = filteredTasks.length;
      const notStarted = filteredTasks.filter((t) => t.status === 'ASSIGNED').length;
      const working = filteredTasks.filter((t) =>
        ['IN_PROGRESS', 'REWORK_REQUIRED'].includes(t.status)
      ).length;
      const overdue = filteredTasks.filter((t) => isOverdueIncident(t)).length;
      const done = filteredTasks.filter((t) =>
        ['RESOLVED', 'CLOSED', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION'].includes(t.status)
      ).length;
      return { totalAssigned, notStarted, working, overdue, done };
    }

    const totalAssigned = filteredTasks.length;
    const notStarted = filteredTasks.filter((t) => t.status === 'INSPECTION_ASSIGNED').length;
    const working = filteredTasks.filter((t) => t.status === 'INSPECTING').length;
    const overdue = filteredTasks.filter((t) => isOverdueIncident(t)).length;
    const done = filteredTasks.filter((t) => t.status === 'INSPECTED').length;
    return { totalAssigned, notStarted, working, overdue, done };
  }, [filteredTasks, staffScope]);

  // Lịch công tác hôm nay & việc ưu tiên cao
  const scheduleAndPriorityTasks = useMemo(() => {
    const activeStatuses =
      staffScope === 'CONSTRUCTION'
        ? ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED']
        : ['INSPECTION_ASSIGNED', 'INSPECTING'];

    const sevWeight: Record<string, number> = {
      CRITICAL: 4,
      HIGH: 3,
      MEDIUM: 2,
      LOW: 1,
    };

    return teamScopedTasks
      .filter((t) => activeStatuses.includes(t.status))
      .sort((a, b) => {
        const aRework = a.status === 'REWORK_REQUIRED' ? 1 : 0;
        const bRework = b.status === 'REWORK_REQUIRED' ? 1 : 0;
        if (aRework !== bRework) return bRework - aRework;

        const aOverdue = isOverdueIncident(a) || a.flag === 'SLA_OVERDUE' ? 1 : 0;
        const bOverdue = isOverdueIncident(b) || b.flag === 'SLA_OVERDUE' ? 1 : 0;
        if (aOverdue !== bOverdue) return bOverdue - aOverdue;

        const aToday = isTodayIso(a.plannedDeadline) || isTodayIso(a.createdAt) ? 1 : 0;
        const bToday = isTodayIso(b.plannedDeadline) || isTodayIso(b.createdAt) ? 1 : 0;
        if (aToday !== bToday) return bToday - aToday;

        return (sevWeight[b.severity || 'MEDIUM'] || 0) - (sevWeight[a.severity || 'MEDIUM'] || 0);
      })
      .slice(0, 5);
  }, [teamScopedTasks, staffScope]);

  const mapTasks = useMemo(() => {
    const activeStatuses =
      staffScope === 'CONSTRUCTION'
        ? ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED', 'PENDING_ACCEPTANCE']
        : ['INSPECTION_ASSIGNED', 'INSPECTING'];
    return filteredTasks.filter((t) => activeStatuses.includes(t.status));
  }, [filteredTasks, staffScope]);

  return (
    <div className="flex flex-col gap-5">
      {/* 4 chỉ số công việc của đội */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Công việc được giao"
          value={loading ? '...' : `${summary.totalAssigned}`}
          icon={<ClipboardList className="w-5 h-5" />}
          iconWrapperClassName="bg-blue-50 text-blue-600"
          hint={`${summary.done} việc đã xong / chờ duyệt`}
        />
        <StatCard
          label="Chưa thực hiện"
          value={loading ? '...' : `${summary.notStarted}`}
          icon={<Clock className="w-5 h-5" />}
          iconWrapperClassName="bg-teal-50 text-teal-600"
          hint="Mới giao, cần tiếp nhận"
        />
        <StatCard
          label="Đang thực hiện"
          value={loading ? '...' : `${summary.working}`}
          icon={<Wrench className="w-5 h-5" />}
          iconWrapperClassName="bg-amber-50 text-amber-600"
          hint={staffScope === 'CONSTRUCTION' ? 'Đang sửa chữa ngoài hiện trường' : 'Đang khảo sát thực địa'}
        />
        <StatCard
          label="Nhiệm vụ quá hạn"
          value={loading ? '...' : `${summary.overdue}`}
          icon={<AlertTriangle className="w-5 h-5" />}
          iconWrapperClassName={summary.overdue > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}
          hint={summary.overdue > 0 ? 'Cần ưu tiên xử lý ngay' : 'Đang đúng tiến độ'}
        />
      </section>

      {/* Lịch công tác & việc ưu tiên cao + Bản đồ điểm cần xử lý */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Lịch công tác hôm nay & việc ưu tiên cao
                </h3>
                <p className="text-xs text-slate-500">
                  Ưu tiên các điểm quá hạn, đến hạn hôm nay hoặc mức độ khẩn cấp
                </p>
              </div>
            </div>
            <Link
              to={defaultWorkspace}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
            >
              <span>Mở tất cả việc</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {scheduleAndPriorityTasks.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-200">
              Hiện tại đội bạn chưa có nhiệm vụ tồn đọng nào cần xử lý gấp.
            </div>
          ) : (
            <div className="space-y-2.5">
              {scheduleAndPriorityTasks.map((task) => {
                const sev = SEVERITY_META[task.severity || 'MEDIUM'] || SEVERITY_META.MEDIUM;
                const overdue = isOverdueIncident(task) || task.flag === 'SLA_OVERDUE';
                const isRework = task.status === 'REWORK_REQUIRED';
                const actionLabel =
                  staffScope === 'CONSTRUCTION'
                    ? isRework
                      ? 'Sửa lại ngay'
                      : task.status === 'ASSIGNED'
                      ? 'Bắt đầu sửa'
                      : 'Cập nhật tiến độ'
                    : task.status === 'INSPECTION_ASSIGNED'
                    ? 'Bắt đầu khảo sát'
                    : 'Nhập kết quả';
                const actionLink =
                  staffScope === 'CONSTRUCTION' && isRework
                    ? '/construction-tasks?filter=REWORK_REQUIRED'
                    : defaultWorkspace;

                return (
                  <div
                    key={task.id}
                    className={`p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      overdue ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-blue-700">{task.ticketCode}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${sev.badgeClass}`}>
                          {sev.label}
                        </span>
                        <StatusBadge status={task.status} />
                        {overdue && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-semibold">
                            Quá hạn
                          </span>
                        )}
                      </div>
                      <Link
                        to={`/incidents/${task.id}`}
                        className="block text-sm font-semibold text-slate-900 hover:text-blue-600 line-clamp-1"
                      >
                        {task.title}
                      </Link>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                        {task.address && (
                          <span className="inline-flex items-center gap-1 truncate max-w-xs">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate">{task.address}</span>
                          </span>
                        )}
                        {task.plannedDeadline && (
                          <span>Hạn: {new Date(task.plannedDeadline).toLocaleDateString('vi-VN')}</span>
                        )}
                      </div>
                    </div>

                    <Link
                      to={actionLink}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold transition-colors shrink-0 inline-flex items-center gap-1 self-start sm:self-center"
                    >
                      <span>{actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <DashboardIncidentMap
            title="Bản đồ các điểm cần xử lý"
            subtitle="Vị trí hiện trường đang giao cho đội của bạn"
            incidents={mapTasks}
            emptyText="Chưa có điểm hiện trường nào đang mở trên bản đồ."
            heightClassName="h-80"
          />
        </div>
      </section>

      {/* Biểu đồ tiến độ của đội + Thông báo & Tổ đội của tôi */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          <RoleDashboardCharts
            user={user}
            adminAnalytics={null}
            staffTasks={filteredTasks}
            myReports={[]}
            publicIncidents={[]}
            loading={loading}
          />
        </div>

        <div className="lg:col-span-4 flex flex-col gap-5">
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-slate-500 font-medium">Tổ đội của bạn</div>
              <div className="text-sm font-bold text-slate-900 truncate mt-0.5">
                {myTeam?.name || user.teamName || 'Chưa phân đội'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {myTeam
                  ? `${myTeam.memberCount} thành viên • ${myTeam.activeTaskCount} việc đang làm`
                  : 'Xem thông tin thành viên và khu vực phụ trách'}
              </div>
            </div>
            <Link
              to="/my-team"
              className="px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 transition-colors"
            >
              <Users className="w-4 h-4" />
              <span>Xem đội</span>
            </Link>
          </div>

          <div className="flex-1">
            <DashboardNotificationCard
              title="Thông báo công việc"
              emptyText="Chưa có thông báo điều động mới."
            />
          </div>
        </div>
      </section>
    </div>
  );
};
