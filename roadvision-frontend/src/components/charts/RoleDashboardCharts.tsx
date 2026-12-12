import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AdminAnalyticsResponse, Incident, User } from '../../types';
import { getStaffTeamScope } from '../../utils/roleHelpers';
import { DonutChart, DonutSegment } from './DonutChart';
import { HorizontalBarChart, HorizontalBarItem } from './HorizontalBarChart';
import { MiniTrendChart } from './MiniTrendChart';
import { AlertTriangle, ChevronRight, Clock } from 'lucide-react';

interface RoleDashboardChartsProps {
  user: User | null;
  adminAnalytics: AdminAnalyticsResponse | null;
  staffTasks: Incident[];
  myReports: Incident[];
  publicIncidents: Incident[];
  loading: boolean;
}

const CATEGORY_CONFIG: Array<{
  key: string;
  label: string;
  color: string;
  dotClass: string;
  barClass: string;
}> = [
  { key: 'POTHOLE', label: 'Ổ gà & Hố sụt', color: '#e11d48', dotClass: 'bg-rose-600', barClass: 'bg-rose-500' },
  { key: 'ROAD_CRACK', label: 'Vết nứt mặt đường', color: '#f59e0b', dotClass: 'bg-amber-500', barClass: 'bg-amber-500' },
  { key: 'ROAD_FLOODING', label: 'Điểm ngập úng', color: '#2563eb', dotClass: 'bg-blue-600', barClass: 'bg-blue-500' },
  { key: 'ROAD_OBSTACLE', label: 'Chướng ngại vật', color: '#64748b', dotClass: 'bg-slate-500', barClass: 'bg-slate-500' },
  { key: 'COMPLEX_DAMAGE', label: 'Hư hỏng phức hợp', color: '#7c3aed', dotClass: 'bg-violet-600', barClass: 'bg-violet-500' },
  { key: 'OTHER', label: 'Hư hỏng khác', color: '#0ea5e9', dotClass: 'bg-sky-500', barClass: 'bg-sky-500' },
];

function buildCategoryCounts(list: Incident[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of list) {
    const key = item.category || 'OTHER';
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function buildCategorySegments(counts: Record<string, number>): DonutSegment[] {
  return CATEGORY_CONFIG
    .map((cfg) => ({
      id: cfg.key,
      label: cfg.label,
      value: counts[cfg.key] || 0,
      color: cfg.color,
      dotClass: cfg.dotClass,
    }))
    .filter((s) => s.value > 0 || ['POTHOLE', 'ROAD_CRACK', 'ROAD_FLOODING', 'ROAD_OBSTACLE'].includes(s.id));
}

function buildCategoryBars(counts: Record<string, number>): HorizontalBarItem[] {
  return CATEGORY_CONFIG
    .map((cfg) => ({
      id: cfg.key,
      label: cfg.label,
      value: counts[cfg.key] || 0,
      barClass: cfg.barClass,
    }))
    .filter((b) => b.value > 0 || ['POTHOLE', 'ROAD_CRACK', 'ROAD_FLOODING', 'ROAD_OBSTACLE'].includes(b.id));
}

export const RoleDashboardCharts: React.FC<RoleDashboardChartsProps> = ({
  user,
  adminAnalytics,
  staffTasks,
  myReports,
  publicIncidents,
  loading,
}) => {
  const staffScope = getStaffTeamScope(user);

  // 1. Dữ liệu Admin
  const adminCharts = useMemo(() => {
    const sc = adminAnalytics?.statusCounts || {};
    const stageBars: HorizontalBarItem[] = [
      {
        id: 'triage',
        label: 'Tiếp nhận & AI phân tích',
        value: (sc.SUBMITTED || 0) + (sc.AI_ANALYZED || 0) + (sc.VERIFIED || 0),
        barClass: 'bg-blue-500',
        to: '/dispatch',
      },
      {
        id: 'inspection',
        label: 'Đang khảo sát hiện trường',
        value: (sc.INSPECTION_ASSIGNED || 0) + (sc.INSPECTING || 0) + (sc.INSPECTED || 0),
        barClass: 'bg-teal-500',
        to: '/inspection-tasks',
      },
      {
        id: 'construction',
        label: 'Đang thi công sửa chữa',
        value: (sc.ASSIGNED || 0) + (sc.IN_PROGRESS || 0),
        barClass: 'bg-amber-500',
        to: '/construction-tasks',
      },
      {
        id: 'acceptance',
        label: 'Chờ nghiệm thu / Làm lại',
        value: (sc.PENDING_INSPECTION || 0) + (sc.PENDING_ACCEPTANCE || 0) + (sc.REWORK_REQUIRED || 0),
        barClass: 'bg-purple-500',
        to: '/construction-tasks?filter=PENDING_ACCEPTANCE',
      },
      {
        id: 'done',
        label: 'Đã khắc phục & Đóng hồ sơ',
        value: (sc.RESOLVED || 0) + (sc.CLOSED || 0),
        barClass: 'bg-emerald-500',
        to: '/reports',
      },
    ];

    const catSegments = buildCategorySegments(adminAnalytics?.categoryCounts || {});
    const totalCat = catSegments.reduce((s, x) => s + x.value, 0);

    return { stageBars, catSegments, totalCat };
  }, [adminAnalytics]);

  // 2. Dữ liệu Staff (Khảo sát & Thi công)
  const staffCharts = useMemo(() => {
    const now = Date.now();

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

    // Khảo sát segments
    const inspAssigned = inspectionList.filter((t) => t.status === 'INSPECTION_ASSIGNED').length;
    const inspWorking = inspectionList.filter((t) => t.status === 'INSPECTING').length;
    const inspWaiting = inspectionList.filter(
      (t) =>
        t.status === 'INSPECTED' ||
        (!['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'RESOLVED', 'CLOSED'].includes(t.status) &&
          Boolean(t.inspection && t.inspection.confirmedCategory != null))
    ).length;
    const inspTransferred = inspectionList.filter(
      (t) =>
        ['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'RESOLVED', 'CLOSED'].includes(t.status) &&
        Boolean(t.inspection && (t.inspection.confirmedCategory != null || t.inspection.inspectionStatus === 'APPROVED'))
    ).length;

    const inspectionSegments: DonutSegment[] = [
      { id: 'assigned', label: 'Chờ tiếp cận', value: inspAssigned, color: '#0d9488', dotClass: 'bg-teal-600', to: '/inspection-tasks?filter=INSPECTION_ASSIGNED' },
      { id: 'inspecting', label: 'Đang đo đạc', value: inspWorking, color: '#0284c7', dotClass: 'bg-sky-600', to: '/inspection-tasks?filter=INSPECTING' },
      { id: 'waiting', label: 'Chờ duyệt biên bản', value: inspWaiting, color: '#8b5cf6', dotClass: 'bg-violet-500', to: '/inspection-tasks?filter=INSPECTED' },
      { id: 'transferred', label: 'Đã bàn giao thi công', value: inspTransferred, color: '#10b981', dotClass: 'bg-emerald-500', to: '/inspection-tasks?filter=TRANSFERRED' },
    ];

    const inspCatBars = buildCategoryBars(buildCategoryCounts(inspectionList));
    const inspSeveritySummary = {
      critical: inspectionList.filter((t) => t.severity === 'CRITICAL').length,
      high: inspectionList.filter((t) => t.severity === 'HIGH').length,
      medium: inspectionList.filter((t) => t.severity === 'MEDIUM').length,
      low: inspectionList.filter((t) => t.severity === 'LOW').length,
    };

    // Thi công segments
    const constrOverdue = constructionList.filter(
      (t) =>
        Boolean(t.plannedDeadline) &&
        now > new Date(t.plannedDeadline!).getTime() &&
        ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(t.status)
    ).length;
    const constrRework = constructionList.filter((t) => t.status === 'REWORK_REQUIRED').length;
    const constrOnTimeWorking = constructionList.filter(
      (t) =>
        ['ASSIGNED', 'IN_PROGRESS'].includes(t.status) &&
        (!t.plannedDeadline || now <= new Date(t.plannedDeadline).getTime())
    ).length;
    const constrPendingAccept = constructionList.filter((t) =>
      ['PENDING_ACCEPTANCE', 'PENDING_INSPECTION'].includes(t.status)
    ).length;
    const constrDone = constructionList.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status)).length;

    const constructionSegments: DonutSegment[] = [
      { id: 'ontime', label: 'Đang thi công đúng hạn', value: constrOnTimeWorking, color: '#d97706', dotClass: 'bg-amber-600', to: '/construction-tasks?filter=IN_PROGRESS' },
      { id: 'overdue', label: 'Quá hạn dự kiến', value: constrOverdue, color: '#e11d48', dotClass: 'bg-rose-600', to: '/construction-tasks?filter=OVERDUE' },
      { id: 'rework', label: 'Yêu cầu làm lại', value: constrRework, color: '#f97316', dotClass: 'bg-orange-500', to: '/construction-tasks?filter=REWORK_REQUIRED' },
      { id: 'pending', label: 'Chờ nghiệm thu', value: constrPendingAccept, color: '#8b5cf6', dotClass: 'bg-violet-500', to: '/construction-tasks?filter=PENDING_ACCEPTANCE' },
      { id: 'done', label: 'Đã hoàn tất', value: constrDone, color: '#10b981', dotClass: 'bg-emerald-500', to: '/construction-tasks?filter=DONE' },
    ];

    const constrCatBars = buildCategoryBars(buildCategoryCounts(constructionList));
    const urgentConstructionList = constructionList
      .filter((t) => ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(t.status))
      .sort((a, b) => {
        const da = a.plannedDeadline ? new Date(a.plannedDeadline).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.plannedDeadline ? new Date(b.plannedDeadline).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      })
      .slice(0, 3);

    return {
      inspectionTotal: inspectionList.length,
      inspectionSegments,
      inspCatBars,
      inspSeveritySummary,
      constructionTotal: constructionList.length,
      constructionSegments,
      constrCatBars,
      urgentConstructionList,
    };
  }, [staffTasks, user?.teamId]);

  // 3. Dữ liệu Công dân & Khách
  const citizenAndPublicCharts = useMemo(() => {
    const myNew = myReports.filter((r) => ['SUBMITTED', 'AI_ANALYZED', 'VERIFIED'].includes(r.status)).length;
    const myWorking = myReports.filter((r) =>
      ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED', 'ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION', 'REWORK_REQUIRED'].includes(r.status)
    ).length;
    const myResolvedWaiting = myReports.filter((r) => r.status === 'RESOLVED').length;
    const myClosed = myReports.filter((r) => r.status === 'CLOSED').length;

    const mySegments: DonutSegment[] = [
      { id: 'new', label: 'Chờ tiếp nhận / duyệt', value: myNew, color: '#3b82f6', dotClass: 'bg-blue-500', to: '/my-reports' },
      { id: 'working', label: 'Đang khảo sát & sửa chữa', value: myWorking, color: '#f59e0b', dotClass: 'bg-amber-500', to: '/my-reports' },
      { id: 'review', label: 'Chờ bạn đánh giá', value: myResolvedWaiting, color: '#8b5cf6', dotClass: 'bg-violet-500', to: '/feedback' },
      { id: 'closed', label: 'Đã nghiệm thu hoàn tất', value: myClosed, color: '#10b981', dotClass: 'bg-emerald-500', to: '/my-reports' },
    ];
    const myCatBars = buildCategoryBars(buildCategoryCounts(myReports));

    // Khách công khai
    const pubSegments = buildCategorySegments(buildCategoryCounts(publicIncidents));
    const pubPending = publicIncidents.filter((i) => ['SUBMITTED', 'AI_ANALYZED', 'VERIFIED'].includes(i.status)).length;
    const pubWorking = publicIncidents.filter((i) =>
      ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED', 'ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION', 'REWORK_REQUIRED'].includes(i.status)
    ).length;
    const pubDone = publicIncidents.filter((i) => ['RESOLVED', 'CLOSED'].includes(i.status)).length;
    const pubStatusBars: HorizontalBarItem[] = [
      { id: 'pub-pending', label: 'Chờ kiểm duyệt & điều phối', value: pubPending, barClass: 'bg-blue-500', to: '/map' },
      { id: 'pub-working', label: 'Đang khảo sát & thi công', value: pubWorking, barClass: 'bg-amber-500', to: '/map' },
      { id: 'pub-done', label: 'Đã khắc phục hoàn thành', value: pubDone, barClass: 'bg-emerald-500', to: '/map' },
    ];

    return { mySegments, myCatBars, pubSegments, pubStatusBars };
  }, [myReports, publicIncidents]);

  if (loading) {
    return (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 h-64 bg-white rounded-xl border border-slate-200 p-6 animate-pulse flex flex-col justify-between">
          <div className="h-4 w-44 bg-slate-200 rounded" />
          <div className="h-36 bg-slate-100 rounded-lg" />
        </div>
        <div className="lg:col-span-6 h-64 bg-white rounded-xl border border-slate-200 p-6 animate-pulse flex flex-col justify-between">
          <div className="h-4 w-44 bg-slate-200 rounded" />
          <div className="h-36 bg-slate-100 rounded-lg" />
        </div>
      </section>
    );
  }

  // VIEW 1: ADMIN DASHBOARD CHARTS
  if (user?.role === 'ROLE_ADMIN') {
    return (
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <HorizontalBarChart
            title="Phễu tiến độ quy trình 7 giai đoạn"
            subtitle="Phân bổ toàn bộ hồ sơ sự cố theo từng bước xử lý hiện tại"
            items={adminCharts.stageBars}
            headerAction={
              <Link to="/dispatch" className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5">
                <span>Mở điều phối</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
        </div>

        <div className="xl:col-span-5">
          <DonutChart
            title="Cơ cấu hư hỏng toàn mạng lưới"
            subtitle="Tỷ trọng từng nhóm sự cố mặt đường"
            centerLabel="Tổng hồ sơ"
            centerValue={adminCharts.totalCat}
            segments={adminCharts.catSegments}
            headerAction={
              <Link to="/analytics" className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5">
                <span>Xem thống kê</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
        </div>

        <div className="xl:col-span-12">
          <MiniTrendChart
            title="Xu hướng tiếp nhận & nghiệm thu theo khung giờ"
            subtitle="So sánh lưu lượng phản ánh mới với số sự cố đã hoàn thành nghiệm thu"
            points={adminAnalytics?.telemetricStream || []}
          />
        </div>
      </section>
    );
  }

  // VIEW 2: TỔ KHẢO SÁT DASHBOARD CHARTS
  if (user?.role === 'ROLE_STAFF' && staffScope !== 'CONSTRUCTION') {
    return (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          <DonutChart
            title="Tiến độ nhiệm vụ khảo sát của tổ"
            subtitle="Nhấn vào từng trạng thái để lọc nhanh danh sách hiện trường"
            centerLabel="Tổng khảo sát"
            centerValue={staffCharts.inspectionTotal}
            segments={staffCharts.inspectionSegments}
            emptyText="Tổ chưa có nhiệm vụ khảo sát nào được giao"
            headerAction={
              <Link to="/inspection-tasks" className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-0.5">
                <span>Mở danh sách</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
        </div>

        <div className="lg:col-span-6">
          <HorizontalBarChart
            title="Phân loại & Mức độ sự cố cần đo đạc"
            subtitle="Cơ cấu nhóm hư hỏng đang được giao cho tổ khảo sát"
            items={staffCharts.inspCatBars}
            emptyText="Chưa có dữ liệu phân loại cho tổ khảo sát"
            footerSlot={
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-slate-500 font-medium">Mức độ thực địa:</span>
                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                  Khẩn cấp: {staffCharts.inspSeveritySummary.critical}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                  Nghiêm trọng: {staffCharts.inspSeveritySummary.high}
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                  Trung bình: {staffCharts.inspSeveritySummary.medium}
                </span>
              </div>
            }
          />
        </div>
      </section>
    );
  }

  // VIEW 3: TỔ THI CÔNG DASHBOARD CHARTS
  if (user?.role === 'ROLE_STAFF' && staffScope === 'CONSTRUCTION') {
    return (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          <DonutChart
            title="Tiến độ công trình & thời hạn"
            subtitle="Theo dõi công trình đúng hạn, quá hạn và yêu cầu làm lại"
            centerLabel="Công trình"
            centerValue={staffCharts.constructionTotal}
            segments={staffCharts.constructionSegments}
            emptyText="Tổ chưa có công trình thi công nào được giao"
            headerAction={
              <Link to="/construction-tasks" className="text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-0.5">
                <span>Mở danh sách</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
        </div>

        <div className="lg:col-span-6">
          <HorizontalBarChart
            title="Hạng mục thi công & hạn sắp tới"
            subtitle="Phân bổ theo nhóm hư hỏng và các công trình cần ưu tiên"
            items={staffCharts.constrCatBars}
            emptyText="Chưa có dữ liệu công trình thi công"
            footerSlot={
              staffCharts.urgentConstructionList.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Công trình có hạn gần nhất:</span>
                  </div>
                  <div className="space-y-1">
                    {staffCharts.urgentConstructionList.map((item) => {
                      const isOverdue = Boolean(item.plannedDeadline && Date.now() > new Date(item.plannedDeadline).getTime());
                      return (
                        <Link
                          key={item.id}
                          to={`/incidents/${item.id}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 text-xs transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-blue-700 shrink-0">{item.ticketCode}</span>
                            <span className="text-slate-700 truncate">{item.title}</span>
                          </div>
                          {item.plannedDeadline ? (
                            <span className={`text-[10px] font-mono font-semibold shrink-0 flex items-center gap-1 ${isOverdue ? 'text-rose-600' : 'text-slate-500'}`}>
                              {isOverdue && <AlertTriangle className="w-3 h-3" />}
                              {new Date(item.plannedDeadline).toLocaleDateString('vi-VN')}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 shrink-0">Chưa gắn hạn</span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ) : undefined
            }
          />
        </div>
      </section>
    );
  }

  // VIEW 4: CÔNG DÂN (ROLE_CITIZEN)
  if (user?.role === 'ROLE_CITIZEN') {
    return (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          <DonutChart
            title="Tiến độ các phản ánh của tôi"
            subtitle="Theo dõi các điểm hư hại bạn đã đóng góp cho thành phố"
            centerLabel="Đã gửi"
            centerValue={myReports.length}
            segments={citizenAndPublicCharts.mySegments}
            emptyText="Bạn chưa gửi phản ánh sự cố nào"
            headerAction={
              <Link to="/my-reports" className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5">
                <span>Xem tất cả</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
        </div>

        <div className="lg:col-span-6">
          <HorizontalBarChart
            title="Phân loại sự cố bạn đã phản ánh"
            subtitle="Thống kê theo từng nhóm hư hỏng mặt đường"
            items={citizenAndPublicCharts.myCatBars}
            emptyText="Gửi phản ánh đầu tiên để bắt đầu tích lũy điểm uy tín"
          />
        </div>
      </section>
    );
  }

  // VIEW 5: KHÁCH CÔNG KHAI (!user)
  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-6">
        <DonutChart
          title="Cơ cấu sự cố trên bản đồ"
          subtitle="Tổng hợp các điểm hư hỏng đang hiển thị công khai"
          centerLabel="Tổng điểm"
          centerValue={publicIncidents.length}
          segments={citizenAndPublicCharts.pubSegments}
          headerAction={
            <Link to="/map" className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5">
              <span>Mở bản đồ</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          }
        />
      </div>

      <div className="lg:col-span-6">
        <HorizontalBarChart
          title="Tình trạng tiếp nhận & xử lý công khai"
          subtitle="Minh bạch tiến độ giải tỏa mặt đường theo thời gian thực"
          items={citizenAndPublicCharts.pubStatusBars}
        />
      </div>
    </section>
  );
};
