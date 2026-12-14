import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { incidentApi } from '../services/incidentApi';
import { useAuth } from '../context/AuthContext';
import { Team } from '../types';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { EmptyState } from '../components/ui/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { LeafletMap } from '../components/LeafletMap';
import { getDefaultWorkspaceRoute } from '../utils/roleHelpers';
import {
  Users,
  Crown,
  MapPin,
  Phone,
  Mail,
  Briefcase,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  Compass,
  HardHat,
  RefreshCw,
} from 'lucide-react';

const TEAM_TYPE_LABEL: Record<string, string> = {
  INSPECTION: 'Đội khảo sát hiện trường',
  CONSTRUCTION: 'Đội thi công sửa chữa',
  EMERGENCY: 'Đội xử lý khẩn cấp',
  PATROL: 'Đội tuần tra tuyến đường',
};

const AVAILABILITY_META: Record<
  string,
  { label: string; className: string }
> = {
  AVAILABLE: {
    label: 'Sẵn sàng nhận việc',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  BUSY: {
    label: 'Đang có việc',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  OVERLOADED: {
    label: 'Đang nhiều việc',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  INACTIVE: {
    label: 'Tạm ngưng',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const SEVERITY_LABEL: Record<string, { label: string; className: string }> = {
  CRITICAL: { label: 'Khẩn cấp', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  HIGH: { label: 'Nghiêm trọng', className: 'bg-orange-50 text-orange-700 border-orange-200' },
  MEDIUM: { label: 'Trung bình', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  LOW: { label: 'Nhẹ', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const MyTeamPage: React.FC = () => {
  const { user } = useAuth();
  const [team, setTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notAssigned, setNotAssigned] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const defaultWorkspace = getDefaultWorkspaceRoute(user);

  const fetchMyTeam = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotAssigned(false);
    try {
      const res = await incidentApi.getMyTeam();
      setTeam(res.data);
    } catch (err: any) {
      if (err?.response?.status === 404) {
        setNotAssigned(true);
        setTeam(null);
      } else {
        setError('Chưa tải được thông tin tổ đội. Bạn thử tải lại nhé.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMyTeam();
  }, [fetchMyTeam]);

  const sortedMembers = useMemo(() => {
    if (!team?.members) return [];
    return [...team.members].sort((a, b) => {
      const aLeader = a.isTeamLeader || a.id === team.leaderId ? 1 : 0;
      const bLeader = b.isTeamLeader || b.id === team.leaderId ? 1 : 0;
      if (aLeader !== bLeader) return bLeader - aLeader;
      if (a.id === user?.id) return -1;
      if (b.id === user?.id) return 1;
      return a.fullName.localeCompare(b.fullName, 'vi');
    });
  }, [team, user?.id]);

  const overdueActiveCount = useMemo(() => {
    if (!team?.activeTasks) return 0;
    const now = Date.now();
    return team.activeTasks.filter(
      (t) => Boolean(t.plannedDeadline) && now > new Date(t.plannedDeadline!).getTime()
    ).length;
  }, [team?.activeTasks]);

  if (loading) {
    return (
      <div className="flex flex-col gap-5 pb-12">
        <div className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse p-6" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (notAssigned) {
    return (
      <div className="flex flex-col gap-5 pb-12">
        <PageHeader
          eyebrow="Thông tin đội ngũ"
          eyebrowIcon={<Users className="w-3.5 h-3.5" />}
          title="Tổ đội của tôi"
          description="Xem thông tin đội phụ trách, các thành viên cùng đội và công việc cả đội đang thực hiện."
        />
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <EmptyState
            icon={<Users className="w-8 h-8 text-slate-400" />}
            title="Bạn chưa được xếp vào tổ đội nào"
            description="Khi quản trị viên phân công bạn vào một đội khảo sát hoặc đội thi công, thông tin đội và đồng đội sẽ hiển thị tại đây."
            action={
              <Link
                to={defaultWorkspace}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
              >
                <span>Về danh sách công việc</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  if (error || !team) {
    return (
      <div className="flex flex-col gap-5 pb-12">
        <PageHeader
          eyebrow="Thông tin đội ngũ"
          eyebrowIcon={<Users className="w-3.5 h-3.5" />}
          title="Tổ đội của tôi"
        />
        <div className="bg-white rounded-xl border border-rose-200 p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm font-medium text-slate-800">{error || 'Không có dữ liệu tổ đội.'}</p>
          <button
            type="button"
            onClick={fetchMyTeam}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Thử tải lại</span>
          </button>
        </div>
      </div>
    );
  }

  const availMeta = AVAILABILITY_META[team.availabilityStatus || 'AVAILABLE'] || AVAILABILITY_META.AVAILABLE;
  const teamTypeLabel = TEAM_TYPE_LABEL[team.teamType] || team.teamType;
  const activeTasks = team.activeTasks || [];

  return (
    <div className="flex flex-col gap-5 pb-24">
      <PageHeader
        eyebrow={teamTypeLabel}
        eyebrowIcon={team.teamType === 'INSPECTION' ? <Compass className="w-3.5 h-3.5" /> : <HardHat className="w-3.5 h-3.5" />}
        eyebrowClassName={team.teamType === 'INSPECTION' ? 'text-teal-700' : 'text-amber-700'}
        title={team.name}
        description={
          team.description ||
          `Địa bàn phụ trách: ${team.zoneName || 'Chưa cập nhật'}${team.corridor ? ` • ${team.corridor}` : ''}`
        }
        rightContent={
          <>
            <span className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${availMeta.className}`}>
              {availMeta.label}
            </span>
            <Link
              to={defaultWorkspace}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
            >
              <span>Xem việc của đội</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </>
        }
      />

      {/* 4 chỉ số nhanh của tổ đội (Enterprise SaaS: border-t-2, tabular-nums) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="h-full bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-blue-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Thành viên trong đội</span>
            <Users className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {team.memberCount} người
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">Nhân sự biên chế tổ đội</div>
        </div>

        <div className="h-full bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-amber-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Việc đội đang xử lý</span>
            <Briefcase className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {team.activeTaskCount} việc
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">Hồ sơ đang phụ trách</div>
        </div>

        <div className={`h-full bg-white p-4 rounded-lg border border-slate-200 border-t-2 ${overdueActiveCount > 0 ? 'border-t-rose-500' : 'border-t-emerald-500'} flex flex-col justify-between`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Việc quá hạn</span>
            <Clock className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {overdueActiveCount} việc
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">Theo hạn hoàn thành dự kiến</div>
        </div>

        <div className="h-full bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-slate-400 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Vai trò của bạn</span>
            <Crown className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 whitespace-nowrap mt-2 leading-tight">
            {user?.isTeamLeader || team.leaderId === user?.id ? 'Tổ trưởng' : 'Thành viên'}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">Quyền hạn trong tổ</div>
        </div>
      </div>

      {/* Thành viên + Thông tin trụ sở / bản đồ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Danh sách thành viên */}
        <section className="lg:col-span-7 bg-white rounded-lg border border-slate-200 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Thành viên trong đội ({sortedMembers.length})</h2>
              <p className="text-xs text-slate-500 mt-0.5">Thông tin liên hệ nhanh và khối lượng việc từng thành viên</p>
            </div>
          </div>

          {sortedMembers.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Chưa có danh sách thành viên.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedMembers.map((member) => {
                const isLeader = member.isTeamLeader || member.id === team.leaderId;
                const isMe = member.id === user?.id;
                return (
                  <div
                    key={member.id}
                    className={`py-3 px-3 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isMe ? 'bg-blue-50/50' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isLeader
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {member.fullName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900">{member.fullName}</span>
                          {isLeader && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold">
                              <Crown className="w-3 h-3" /> Tổ trưởng
                            </span>
                          )}
                          {isMe && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-700 text-[10px] font-semibold">
                              Bạn
                            </span>
                          )}
                        </div>
                        {member.specialization && (
                          <p className="text-xs text-slate-500 mt-0.5">{member.specialization}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500">
                          {member.phone && (
                            <a href={`tel:${member.phone}`} className="inline-flex items-center gap-1 hover:text-blue-600">
                              <Phone className="w-3 h-3" /> {member.phone}
                            </a>
                          )}
                          {member.email && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <Mail className="w-3 h-3" /> {member.email}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {member.activeTasksCount !== undefined && (
                        <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-medium">
                          {member.activeTasksCount} việc
                        </span>
                      )}
                      {member.isActive === false ? (
                        <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-500 text-[11px]">Tạm nghỉ</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Đang làm việc
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Thông tin chung & điểm tập kết */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Thông tin địa bàn & điểm tập kết</h2>
            <p className="text-xs text-slate-500 mt-0.5">Khu vực phụ trách và vị trí xuất phát của đội</p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-slate-500">Khu vực / Tuyến phụ trách</div>
                <div className="font-semibold text-slate-800 mt-0.5">
                  {team.zoneName || 'Chưa cập nhật'}
                  {team.corridor ? ` • ${team.corridor}` : ''}
                </div>
                {team.baseAddress && (
                  <div className="text-slate-600 mt-0.5">Trụ sở: {team.baseAddress}</div>
                )}
              </div>
            </div>

            {team.leaderName && (
              <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                <Crown className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-slate-500">Tổ trưởng phụ trách</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {team.leaderName}
                    {team.leaderPhone ? ` • ${team.leaderPhone}` : ''}
                  </div>
                </div>
              </div>
            )}
          </div>

          {team.baseLatitude != null && team.baseLongitude != null ? (
            <div className="h-52 rounded-lg overflow-hidden border border-slate-200">
              <LeafletMap
                latitude={team.baseLatitude}
                longitude={team.baseLongitude}
                popupTitle={team.name}
              />
            </div>
          ) : (
            <div className="h-36 rounded-lg bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
              Chưa có tọa độ điểm tập kết của đội
            </div>
          )}
        </section>
      </div>

      {/* Công việc cả đội đang thực hiện */}
      <section className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Công việc đội đang xử lý ({activeTasks.length})</h2>
            <p className="text-xs text-slate-500 mt-0.5">Bấm vào từng sự cố để xem chi tiết hoặc cập nhật tiến độ</p>
          </div>
          <Link
            to={defaultWorkspace}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
          >
            <span>Đi tới danh sách công việc</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {activeTasks.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="w-7 h-7 text-emerald-500" />}
            title="Đội hiện chưa có công việc tồn đọng"
            description="Khi quản trị viên giao nhiệm vụ mới cho đội, danh sách sẽ hiển thị ở đây."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeTasks.map((task) => {
              const sevMeta = SEVERITY_LABEL[task.severity || 'MEDIUM'] || SEVERITY_LABEL.MEDIUM;
              const isOverdue = Boolean(
                task.plannedDeadline && Date.now() > new Date(task.plannedDeadline).getTime()
              );
              return (
                <Link
                  key={task.id}
                  to={`/incidents/${task.id}`}
                  className="p-3.5 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50/20 transition-colors flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-blue-700">{task.ticketCode}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${sevMeta.className}`}>
                          {sevMeta.label}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-1 line-clamp-1">{task.title}</h3>
                    </div>
                    <StatusBadge status={task.status} />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                    <span className="truncate">{task.address || 'Chưa có địa chỉ cụ thể'}</span>
                    {task.plannedDeadline && (
                      <span
                        className={`shrink-0 font-medium inline-flex items-center gap-1 ${
                          isOverdue ? 'text-rose-600' : 'text-slate-600'
                        }`}
                      >
                        {isOverdue && <AlertTriangle className="w-3 h-3" />}
                        Hạn: {new Date(task.plannedDeadline).toLocaleDateString('vi-VN')}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
