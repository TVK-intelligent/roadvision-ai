import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Incident, User } from '../../types';
import { StatCard } from '../ui/StatCard';
import { StatusBadge } from '../StatusBadge';
import { RoleDashboardCharts } from '../charts/RoleDashboardCharts';
import { DashboardIncidentMap } from './DashboardIncidentMap';
import { DashboardNotificationCard } from './DashboardNotificationCard';
import { DateRangeFilter, filterIncidentsByDate } from './dashboardUtils';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  PlusCircle,
  ChevronRight,
  MapPin,
} from 'lucide-react';

interface CitizenDashboardProps {
  user: User;
  reports: Incident[];
  dateRange: DateRangeFilter;
  loading: boolean;
}

export const CitizenDashboard: React.FC<CitizenDashboardProps> = ({
  user,
  reports,
  dateRange,
  loading,
}) => {
  const filteredReports = useMemo(
    () => filterIncidentsByDate(reports, dateRange),
    [reports, dateRange]
  );

  const summary = useMemo(() => {
    const total = filteredReports.length;
    const pendingVerify = filteredReports.filter((r) =>
      ['SUBMITTED', 'AI_ANALYZED', 'VERIFIED'].includes(r.status)
    ).length;
    const inProgress = filteredReports.filter((r) =>
      [
        'INSPECTION_ASSIGNED',
        'INSPECTING',
        'INSPECTED',
        'ASSIGNED',
        'IN_PROGRESS',
        'PENDING_ACCEPTANCE',
        'PENDING_INSPECTION',
        'REWORK_REQUIRED',
      ].includes(r.status)
    ).length;
    const done = filteredReports.filter((r) =>
      ['RESOLVED', 'CLOSED'].includes(r.status)
    ).length;
    const rejected = filteredReports.filter((r) => r.status === 'REJECTED').length;

    return {
      total,
      pendingVerify,
      inProgress,
      done,
      rejected,
      attentionCount: pendingVerify + rejected,
    };
  }, [filteredReports]);

  const recentReports = useMemo(
    () =>
      [...filteredReports]
        .sort((a, b) => {
          const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return tb - ta;
        })
        .slice(0, 5),
    [filteredReports]
  );

  return (
    <div className="flex flex-col gap-5">
      {/* 4 chỉ số cá nhân của người dân */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Tổng phản ánh đã gửi"
          value={loading ? '...' : `${summary.total}`}
          icon={<FileText className="w-5 h-5" />}
          iconWrapperClassName="bg-blue-50 text-blue-600"
          hint="Tất cả báo cáo bạn đã gửi"
        />
        <StatCard
          label="Đang xử lý"
          value={loading ? '...' : `${summary.inProgress}`}
          icon={<Clock className="w-5 h-5" />}
          iconWrapperClassName="bg-amber-50 text-amber-600"
          hint="Đang khảo sát hoặc thi công"
        />
        <StatCard
          label="Đã hoàn thành"
          value={loading ? '...' : `${summary.done}`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          iconWrapperClassName="bg-emerald-50 text-emerald-600"
          hint="Đã sửa xong hoặc đóng hồ sơ"
        />
        <StatCard
          label="Chờ xác minh / Từ chối"
          value={loading ? '...' : `${summary.attentionCount}`}
          icon={<AlertCircle className="w-5 h-5" />}
          iconWrapperClassName={summary.rejected > 0 ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600'}
          hint={`${summary.pendingVerify} chờ xác minh • ${summary.rejected} bị từ chối`}
        />
      </section>

      {/* Bản đồ phản ánh gần đây + Danh sách phản ánh mới nhất */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <DashboardIncidentMap
            title="Bản đồ phản ánh của bạn"
            subtitle="Vị trí các điểm hư hỏng bạn đã gửi phản ánh"
            incidents={filteredReports}
            focusVietnam
            emptyText="Bạn chưa có phản ánh nào có vị trí trên bản đồ trong khoảng thời gian này."
            headerAction={
              <Link
                to="/map"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5"
              >
                <span>Bản đồ toàn khu vực</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Phản ánh mới nhất của bạn</h3>
              <p className="text-xs text-slate-500 mt-0.5">Theo dõi nhanh tiến độ từng phản ánh</p>
            </div>
            <Link
              to="/my-reports"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5 shrink-0"
            >
              <span>Xem tất cả</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentReports.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-3">
              <p className="text-xs text-slate-500">Bạn chưa gửi phản ánh nào trong khoảng thời gian này.</p>
              <Link
                to="/report"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Gửi phản ánh mới</span>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentReports.map((item) => (
                <Link
                  key={item.id}
                  to={`/incidents/${item.id}`}
                  className="py-2.5 px-2.5 -mx-2.5 rounded-lg hover:bg-slate-50 transition-colors flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-blue-700">
                        {item.ticketCode}
                      </span>
                      {item.createdAt && (
                        <span className="text-[11px] text-slate-400">
                          {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-slate-900 line-clamp-1 mt-0.5">
                      {item.title}
                    </div>
                    {item.address && (
                      <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5 inline-flex items-center gap-1 max-w-full">
                        <MapPin className="w-3 h-3 shrink-0 text-slate-400" />
                        <span className="truncate">{item.address}</span>
                      </div>
                    )}
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={item.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Biểu đồ thống kê cá nhân (2 cột 50/50 cân đối, ngang hàng) */}
      <section>
        <RoleDashboardCharts
          user={user}
          adminAnalytics={null}
          staffTasks={[]}
          myReports={filteredReports}
          publicIncidents={[]}
          loading={loading}
        />
      </section>

      {/* Thông báo về phản ánh của bạn */}
      <section>
        <DashboardNotificationCard
          title="Thông báo về phản ánh của bạn"
          emptyText="Khi phản ánh có cập nhật mới, thông báo sẽ hiện ở đây."
        />
      </section>
    </div>
  );
};
