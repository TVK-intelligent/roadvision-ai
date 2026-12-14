import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { incidentApi } from '../services/incidentApi';
import { getApiErrorMessage } from '../services/axiosClient';
import { Incident, IncidentStatus, EvidenceStage } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Pagination } from '../components/Pagination';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/ui/PageHeader';
import { FilterBar } from '../components/ui/FilterBar';
import { EmptyState } from '../components/ui/EmptyState';
import { TaskMapView } from '../components/TaskMapView';
import {
  calculateBoQ,
  resolveBoQMaterials,
  serializeCustomBoQMaterials,
  parseMaterialsJson,
  BoQBreakdownItem,
} from '../utils/boqCalculator';
import {
  buildGoogleMapsDirectionsUrl,
  notifyTasksUpdated,
  TASKS_UPDATED_EVENT,
} from '../utils/roleHelpers';
import {
  Search,
  Navigation,
  LayoutGrid,
  Map as MapIcon,
  Hammer,
  HardHat,
  CheckCircle2,
  Clock,
  Upload,
  AlertCircle,
  MapPin,
  X,
  Camera,
  Send,
  Calendar,
  Sparkles,
  ShieldCheck,
  Eye,
  AlertTriangle,
  RotateCcw,
  Check,
  Layers,
  FileCheck,
  RefreshCw,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';

export const ConstructionTasksPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ROLE_ADMIN';
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState<Incident[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>(() => searchParams.get('filter') || 'ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'LIST' | 'MAP'>('LIST');

  useEffect(() => {
    const paramFilter = searchParams.get('filter') || 'ALL';
    if (paramFilter !== filter) {
      setFilter(paramFilter);
      setPage(0);
    }
  }, [searchParams]);

  // Phân trang
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(6);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);

  // Modal Chụp ảnh tiến độ / nhật ký thi công (BEFORE_WORK, PROGRESS)
  const [selectedEvidenceTask, setSelectedEvidenceTask] = useState<Incident | null>(null);
  const [evidenceStage, setEvidenceStage] = useState<EvidenceStage>('PROGRESS');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidenceNotes, setEvidenceNotes] = useState<string>('');
  const [isSubmittingEvidence, setIsSubmittingEvidence] = useState<boolean>(false);

  // Modal Nộp Báo cáo & Ảnh nghiệm thu hoàn thành (Giai đoạn 6c - Kèm quét AI YOLOv8)
  const [selectedAcceptanceTask, setSelectedAcceptanceTask] = useState<Incident | null>(null);
  const [acceptanceFile, setAcceptanceFile] = useState<File | null>(null);
  const [acceptancePreview, setAcceptancePreview] = useState<string | null>(null);
  const [acceptanceNotes, setAcceptanceNotes] = useState<string>('');
  const [acceptanceLatitude, setAcceptanceLatitude] = useState<number | undefined>(undefined);
  const [acceptanceLongitude, setAcceptanceLongitude] = useState<number | undefined>(undefined);
  const [isGettingAcceptanceGps, setIsGettingAcceptanceGps] = useState<boolean>(false);
  const [acceptanceMaterials, setAcceptanceMaterials] = useState<BoQBreakdownItem[]>([]);
  const [isSubmittingAcceptance, setIsSubmittingAcceptance] = useState<boolean>(false);

  // Modal Báo cáo chậm tiến độ (Giai đoạn 6)
  const [selectedDelayTask, setSelectedDelayTask] = useState<Incident | null>(null);
  const [delayReasonText, setDelayReasonText] = useState<string>('');
  const [isSubmittingDelay, setIsSubmittingDelay] = useState<boolean>(false);

  // Modal Thẩm định Nghiệm thu (Admin Review Modal)
  const [reviewAcceptanceTask, setReviewAcceptanceTask] = useState<Incident | null>(null);
  const [adminDecision, setAdminDecision] = useState<'APPROVE' | 'REWORK'>('APPROVE');
  const [reworkInstructions, setReworkInstructions] = useState<string>('');
  const [acceptanceNotesAdmin, setAcceptanceNotesAdmin] = useState<string>('');
  const [isSubmittingAdminReview, setIsSubmittingAdminReview] = useState<boolean>(false);

  // Modal Thư viện ảnh / Bằng chứng công trường (Gallery Modal)
  const [galleryTask, setGalleryTask] = useState<Incident | null>(null);

  useEffect(() => {
    return () => {
      if (acceptancePreview && acceptancePreview.startsWith('blob:')) {
        URL.revokeObjectURL(acceptancePreview);
      }
    };
  }, [acceptancePreview]);

  const handleAdminReviewAcceptance = async () => {
    if (!reviewAcceptanceTask) return;
    if (adminDecision === 'REWORK' && (!reworkInstructions || reworkInstructions.trim().length < 10)) {
      toast.warning('Bạn hãy ghi rõ chỗ cần sửa lại tối thiểu 10 ký tự nhé.', 'Thiếu nội dung');
      return;
    }

    setIsSubmittingAdminReview(true);
    try {
      await incidentApi.reviewAcceptance(reviewAcceptanceTask.id, {
        approved: adminDecision === 'APPROVE',
        reworkReason: adminDecision === 'REWORK' ? reworkInstructions.trim() : undefined,
        notes: acceptanceNotesAdmin.trim(),
      });

      if (adminDecision === 'APPROVE') {
        toast.success('Đã xác nhận đạt yêu cầu! Hồ sơ sự cố đã được đóng.', 'Hoàn tất');
      } else {
        toast.info('Đã gửi yêu cầu sửa lại tới đội thi công.', 'Yêu cầu sửa lại');
      }

      setReviewAcceptanceTask(null);
      setReworkInstructions('');
      fetchTasks(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Lỗi khi kiểm tra kết quả'), 'Thông báo');
    } finally {
      setIsSubmittingAdminReview(false);
    }
  };

  const handleDelaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDelayTask) return;
    if (!delayReasonText || delayReasonText.trim().length < 10) {
      toast.warning('Bạn hãy ghi rõ lý do chậm tiến độ tối thiểu 10 ký tự nhé.');
      return;
    }
    setIsSubmittingDelay(true);
    try {
      await incidentApi.reportDelayReason(selectedDelayTask.id, { delayReason: delayReasonText.trim() });
      toast.success('Đã gửi lý do chậm tiến độ tới đội điều phối!', 'Đã gửi báo cáo');
      setSelectedDelayTask(null);
      setDelayReasonText('');
      fetchTasks(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Lỗi khi gửi giải trình'), 'Thông báo');
    } finally {
      setIsSubmittingDelay(false);
    }
  };

  const handleCloseAcceptanceModal = () => {
    setSelectedAcceptanceTask(null);
    setAcceptanceFile(null);
    if (acceptancePreview) URL.revokeObjectURL(acceptancePreview);
    setAcceptancePreview(null);
    setAcceptanceMaterials([]);
    setAcceptanceLatitude(undefined);
    setAcceptanceLongitude(undefined);
  };

  const handleOpenAcceptanceModal = (task: Incident) => {
    setSelectedAcceptanceTask(task);
    setAcceptanceNotes('');
    setAcceptanceLatitude(task.inspection?.actualLatitude ?? task.latitude);
    setAcceptanceLongitude(task.inspection?.actualLongitude ?? task.longitude);

    if (task.inspection && !task.inspection.noDamageFound && task.inspection.estimatedSize) {
      const boq = calculateBoQ({
        category: task.inspection.confirmedCategory || task.category,
        sizeStr: task.inspection.estimatedSize,
      });
      const resolved = resolveBoQMaterials(boq, task.inspection.boqMaterialsJson);
      setAcceptanceMaterials(resolved.items.map((m) => ({ ...m })));
    } else {
      setAcceptanceMaterials([]);
    }
  };

  const handleGetAcceptanceGps = () => {
    if (!navigator.geolocation) {
      toast.warning('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setIsGettingAcceptanceGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setAcceptanceLatitude(Number(pos.coords.latitude.toFixed(6)));
        setAcceptanceLongitude(Number(pos.coords.longitude.toFixed(6)));
        setIsGettingAcceptanceGps(false);
        toast.success(
          `Đã cập nhật GPS thực tế tại công trường (±${Math.round(pos.coords.accuracy || 5)}m)!`,
          'Định vị GPS'
        );
      },
      () => {
        setIsGettingAcceptanceGps(false);
        toast.warning('Không thể lấy vị trí GPS trình duyệt. Đang giữ tọa độ hiện trường.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const fetchTasks = (_targetPage = page, _targetSize = pageSize) => {
    setLoading(true);
    setFetchError(null);
    if (isAdmin) {
      // Admin: Lấy toàn bộ các công trình thi công trên hệ thống
      incidentApi
        .fetchAllIncidents()
        .then((allIncidents) => {
          const constructionOnly = allIncidents.filter((i) =>
            ['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION', 'REWORK_REQUIRED', 'RESOLVED', 'CLOSED'].includes(i.status)
          );
          setTasks(constructionOnly);
          setTotalPages(Math.ceil(constructionOnly.length / pageSize) || 1);
          setTotalElements(constructionOnly.length);
        })
        .catch((err) => {
          console.warn('Lỗi lấy danh sách thi công Admin:', err);
          setFetchError(getApiErrorMessage(err, 'Không thể tải danh sách nhiệm vụ thi công lúc này.'));
        })
        .finally(() => setLoading(false));
    } else {
      // Staff: Chỉ lấy các nhiệm vụ thi công được giao cho chính mình hoặc tổ đội thi công của mình
      incidentApi
        .fetchAllAssignedToMe()
        .then((allTasks) => {
          const constructionOnly = allTasks.filter((i) => {
            const isConstructionStatus = ['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION', 'REWORK_REQUIRED', 'RESOLVED', 'CLOSED'].includes(i.status);
            if (!isConstructionStatus) return false;
            // Nếu là nhân viên tuần tra hoặc khảo sát, không nhận việc thi công
            if (user?.teamType === 'PATROL' || user?.teamType === 'INSPECTION') return false;
            // Nếu có teamId, kiểm tra xem có đúng tổ thi công được giao không
            if (user?.teamId && i.assignedTeamId && i.assignedTeamId !== user.teamId) return false;
            return true;
          });
          setTasks(constructionOnly);
          setTotalPages(Math.ceil(constructionOnly.length / pageSize) || 1);
          setTotalElements(constructionOnly.length);
        })
        .catch((err) => {
          console.warn('Lỗi lấy danh sách thi công Staff:', err);
          setFetchError(getApiErrorMessage(err, 'Không thể tải danh sách nhiệm vụ thi công lúc này.'));
        })
        .finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [isAdmin]);

  useEffect(() => {
    const handleSync = () => fetchTasks();
    window.addEventListener(TASKS_UPDATED_EVENT, handleSync);
    return () => window.removeEventListener(TASKS_UPDATED_EVENT, handleSync);
  }, [isAdmin]);

  // Bắt đầu thi công
  const handleStartConstruction = async (taskId: number) => {
    try {
      await incidentApi.startConstruction(taskId);
      toast.info('Đã chuyển trạng thái sang Đang thi công tại hiện trường!', 'Bắt đầu thi công');
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: 'IN_PROGRESS' as IncidentStatus } : t))
      );
      notifyTasksUpdated();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể bắt đầu thi công'), 'Thông báo');
    }
  };

  // Nộp ảnh bằng chứng
  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvidenceTask) return;
    if (!evidenceFile) {
      toast.warning('Bạn hãy chọn ảnh chụp hiện trường nhé.', 'Thiếu ảnh');
      return;
    }
    if (evidenceFile.size > 15 * 1024 * 1024) {
      toast.warning('Ảnh hơi nặng, bạn hãy chọn ảnh dưới 15MB nhé.', 'Ảnh quá lớn');
      return;
    }
    if (evidenceNotes && evidenceNotes.trim().length > 0 && evidenceNotes.trim().length < 5) {
      toast.warning('Ghi chú công việc cần ít nhất 5 ký tự nhé.', 'Ghi chú hơi ngắn');
      return;
    }

    setIsSubmittingEvidence(true);
    try {
      const fd = new FormData();
      fd.append('stage', evidenceStage);
      fd.append('file', evidenceFile);
      if (evidenceNotes) fd.append('notes', evidenceNotes.trim());
      if (selectedEvidenceTask.latitude) fd.append('latitude', selectedEvidenceTask.latitude.toString());
      if (selectedEvidenceTask.longitude) fd.append('longitude', selectedEvidenceTask.longitude.toString());

      await incidentApi.uploadEvidence(selectedEvidenceTask.id, fd);
      toast.success(`Đã lưu ảnh bằng chứng mốc [${evidenceStage}]!`, 'Tải lên thành công');
      setSelectedEvidenceTask(null);
      setEvidenceFile(null);
      setEvidenceNotes('');
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể tải lên ảnh bằng chứng'), 'Thông báo');
    } finally {
      setIsSubmittingEvidence(false);
    }
  };

  // Gửi hồ sơ nghiệm thu (kèm ảnh hoàn thành & AI quét)
  const handleSubmitAcceptance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAcceptanceTask) return;

    if (!acceptanceFile) {
      toast.warning('Bạn hãy tải lên ảnh chụp sau khi sửa xong nhé.', 'Thiếu ảnh hoàn thành');
      return;
    }
    if (acceptanceFile.size > 15 * 1024 * 1024) {
      toast.warning('Ảnh hơi nặng, bạn hãy chọn ảnh dưới 15MB nhé.', 'Ảnh quá lớn');
      return;
    }
    if (!acceptanceNotes || acceptanceNotes.trim().length < 15) {
      toast.warning('Bạn hãy ghi mô tả kết quả sửa chữa tối thiểu 15 ký tự nhé.', 'Mô tả hơi ngắn');
      return;
    }

    setIsSubmittingAcceptance(true);
    try {
      const fd = new FormData();
      fd.append('file', acceptanceFile);
      fd.append('notes', acceptanceNotes.trim());
      const latToSend = acceptanceLatitude ?? selectedAcceptanceTask.latitude;
      const lngToSend = acceptanceLongitude ?? selectedAcceptanceTask.longitude;
      if (latToSend !== undefined && !isNaN(latToSend)) fd.append('latitude', latToSend.toString());
      if (lngToSend !== undefined && !isNaN(lngToSend)) fd.append('longitude', lngToSend.toString());
      const serializedActualMaterials = serializeCustomBoQMaterials(acceptanceMaterials);
      if (serializedActualMaterials && serializedActualMaterials !== '[]') {
        fd.append('actualMaterialsJson', serializedActualMaterials);
      }

      const res = await incidentApi.submitAcceptance(selectedAcceptanceTask.id, fd);
      const updated = res.data;

      if (updated.resolution?.aiVerificationStatus === 'AI_VERIFIED_CLEAN' || updated.resolution?.aiVerificationStatus === 'VERIFIED_CLEAN') {
        toast.success('Mặt đường đã được sửa phẳng đẹp, không còn dấu hiệu hư hỏng.', 'Đạt yêu cầu');
      } else if (updated.resolution?.aiVerificationStatus === 'AI_WARNING_DEFECT_REMAINS') {
        toast.warning(updated.resolution.aiVerificationNotes || 'Lưu ý: Hệ thống phát hiện vẫn còn dấu hiệu hư hỏng chưa xử lý hết.', 'Cần kiểm tra thêm');
      } else {
        toast.success('Đã gửi kết quả hoàn thành! Đang chờ quản trị viên kiểm tra và đóng hồ sơ.', 'Đã gửi kết quả');
      }

      fetchTasks(page, pageSize);
      notifyTasksUpdated();
      handleCloseAcceptanceModal();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi hồ sơ nghiệm thu'), 'Thông báo');
    } finally {
      setIsSubmittingAcceptance(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'IN_PROGRESS' && !['ASSIGNED', 'IN_PROGRESS'].includes(t.status)) return false;
    if (filter === 'OVERDUE' && !Boolean(t.plannedDeadline && new Date() > new Date(t.plannedDeadline) && ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(t.status))) return false;
    if (filter === 'REWORK_REQUIRED' && t.status !== 'REWORK_REQUIRED') return false;
    if (filter === 'PENDING_ACCEPTANCE' && !['PENDING_ACCEPTANCE', 'PENDING_INSPECTION'].includes(t.status)) return false;
    if (filter === 'DONE' && !['RESOLVED', 'CLOSED'].includes(t.status)) return false;

    if (severityFilter !== 'ALL' && t.severity !== severityFilter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchTicket = t.ticketCode?.toLowerCase().includes(q);
      const matchTitle = t.title?.toLowerCase().includes(q);
      const matchAddr = t.address?.toLowerCase().includes(q);
      const matchTeam = t.assignedTeamName?.toLowerCase().includes(q);
      if (!matchTicket && !matchTitle && !matchAddr && !matchTeam) return false;
    }

    return true;
  });

  const paginatedTasks = filteredTasks.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <div className="flex flex-col gap-5 pb-24">
      {fetchError && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchTasks()}
            className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}
      {/* Header Banner đồng bộ */}
      <PageHeader
        eyebrow={isAdmin ? 'Theo dõi thi công • Quản trị viên' : `Đội thi công • ${user?.teamName || 'Tổ thi công'}`}
        eyebrowIcon={<HardHat className="w-4 h-4 text-amber-600" />}
        eyebrowClassName="text-amber-700"
        title={isAdmin ? 'Theo dõi thi công & tiến độ' : 'Nhiệm vụ thi công hiện trường'}
        description={
          isAdmin
            ? 'Theo dõi tiến độ sửa chữa của các công trình, xử lý trường hợp quá hạn và kiểm tra kết quả hoàn thành.'
            : 'Nhận việc sửa chữa, làm theo phương án đã duyệt, giữ an toàn giao thông và gửi ảnh kết quả sau khi hoàn thành.'
        }
        rightContent={
          <div className="px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 flex items-center gap-2">
            <span className="text-xs text-amber-800">{isAdmin ? 'Tổng số công trình:' : 'Công trình được giao:'}</span>
            <span className="text-sm font-bold text-amber-900 font-mono leading-none">{totalElements}</span>
          </div>
        }
      />

      {/* Khối lọc & tìm kiếm thống nhất */}
      <div className="bg-white rounded-lg border border-slate-200 p-3.5 flex flex-col gap-3">
        <FilterBar
          activeTab={filter}
          onTabChange={(id) => {
            setFilter(id);
            setPage(0);
            if (id === 'ALL') {
              setSearchParams({});
            } else {
              setSearchParams({ filter: id });
            }
          }}
          activeColorClass="bg-amber-600 text-white border-amber-600"
          tabs={[
            { id: 'ALL', label: 'Tất cả công trình', count: tasks.length },
            { id: 'IN_PROGRESS', label: 'Đang thi công', count: tasks.filter((t) => ['ASSIGNED', 'IN_PROGRESS'].includes(t.status)).length },
            { id: 'OVERDUE', label: 'Quá hạn dự kiến', count: tasks.filter((t) => Boolean(t.plannedDeadline && new Date() > new Date(t.plannedDeadline) && ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(t.status))).length },
            { id: 'PENDING_ACCEPTANCE', label: 'Chờ nghiệm thu', count: tasks.filter((t) => ['PENDING_ACCEPTANCE', 'PENDING_INSPECTION'].includes(t.status)).length },
            { id: 'REWORK_REQUIRED', label: 'Yêu cầu làm lại', count: tasks.filter((t) => t.status === 'REWORK_REQUIRED').length },
            { id: 'DONE', label: 'Đã hoàn tất', count: tasks.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status)).length },
          ]}
        />

        {/* Thanh tìm kiếm & lọc mức độ khẩn cấp (h-9 đồng đều) */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Tìm theo mã phiếu (#RC-...), tên đường, địa chỉ hoặc tổ thi công..."
              className="w-full h-9 pl-9 pr-8 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white text-slate-800"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(0);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'ALL', label: 'Mọi mức độ' },
              { id: 'CRITICAL', label: 'Khẩn cấp' },
              { id: 'HIGH', label: 'Nghiêm trọng' },
              { id: 'MEDIUM', label: 'Trung bình' },
              { id: 'LOW', label: 'Thấp' },
            ].map((sev) => (
              <button
                key={sev.id}
                type="button"
                onClick={() => {
                  setSeverityFilter(sev.id);
                  setPage(0);
                }}
                className={`h-9 px-3 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  severityFilter === sev.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200'
                }`}
              >
                {sev.label}
              </button>
            ))}

            <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block" />

            <div className="inline-flex h-9 items-center p-0.5 rounded-md bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('LIST')}
                className={`h-full px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'LIST' ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Danh sách</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('MAP')}
                className={`h-full px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'MAP' ? 'bg-white text-amber-700' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Bản đồ</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Danh Sách Thẻ Nhiệm Vụ Thi Công */}
      {loading ? (
        <div className="py-16 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-amber-600 border-t-transparent mb-2"></div>
          <div className="text-xs font-medium">Đang tải danh sách nhiệm vụ thi công...</div>
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-6 h-6 text-amber-600" />}
          title="Không có công trình nào trong mục này"
          description="Tất cả công trình thi công đã hoàn thành hoặc chưa có nhiệm vụ mới được giao."
        />
      ) : viewMode === 'MAP' ? (
        <TaskMapView tasks={filteredTasks} mode="CONSTRUCTION" />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {paginatedTasks.map((task) => (
              <div
                key={task.id}
                className={`p-5 rounded-lg border shadow-xs flex flex-col justify-between gap-4 transition-colors ${
                  ['RESOLVED', 'CLOSED'].includes(task.status)
                    ? 'bg-linear-to-b from-emerald-50/20 to-white border-emerald-300/80 hover:border-emerald-400'
                    : task.status === 'REWORK_REQUIRED'
                    ? 'bg-linear-to-b from-rose-50/20 to-white border-rose-300 hover:border-rose-400'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex gap-4">
                  <img
                    src={task.imageUrl}
                    alt={task.title}
                    className="w-24 h-24 rounded-md object-cover shrink-0 border border-slate-200"
                  />
                  <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-blue-700">{task.ticketCode}</span>
                      <StatusBadge status={task.status} />
                    </div>
                    <h3 className="font-semibold text-sm text-slate-900 line-clamp-1">{task.title}</h3>
                    <div className="flex items-center gap-1 text-xs text-slate-500 line-clamp-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span>{task.address || `${task.latitude?.toFixed(4)}, ${task.longitude?.toFixed(4)}`}</span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-600 mt-1">
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        Đội: {task.assignedTeamName || task.assignment?.assignedToStaffName || 'Đội Thi công'}
                      </span>
                      {isAdmin && task.assignment?.assignedToStaffName && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          Phụ trách: {task.assignment.assignedToStaffName}
                        </span>
                      )}
                      {task.plannedDeadline && (
                        <span className={`px-1.5 py-0.5 rounded border flex items-center gap-1 font-mono ${
                          new Date() > new Date(task.plannedDeadline) && ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(task.status)
                            ? 'bg-rose-50 text-rose-700 border-rose-200 font-bold'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}>
                          <Calendar className="w-3 h-3 text-slate-500" />
                          Hạn: {new Date(task.plannedDeadline).toLocaleDateString('vi-VN')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Kích thước đo đạc & Vật tư khảo sát thực địa */}
                {task.inspection?.estimatedSize && (() => {
                  const boq = calculateBoQ({
                    category: task.inspection.confirmedCategory || task.category,
                    sizeStr: task.inspection.estimatedSize,
                  });
                  const resolved = resolveBoQMaterials(boq, task.inspection.boqMaterialsJson);
                  return (
                    <div className="text-xs text-blue-900 bg-blue-50/70 p-2.5 rounded-md border border-blue-200 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span>Khối lượng khảo sát: <strong>{task.inspection.estimatedSize}</strong></span>
                        {task.inspection.trafficImpact && (
                          <span className="text-[11px] text-blue-700">Mức ảnh hưởng: {task.inspection.trafficImpact}</span>
                        )}
                      </div>
                      {!task.inspection.noDamageFound && resolved.items.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-blue-200/60">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-800">
                            <Package className="w-3 h-3" />
                            {resolved.isCustom ? 'Vật tư đã chốt thực địa:' : 'Vật tư dự kiến:'}
                          </span>
                          {resolved.items.map((m, idx) => (
                            <span
                              key={idx}
                              className="px-1.5 py-0.5 rounded bg-white border border-blue-200/80 text-[10px] font-medium text-slate-800"
                            >
                              {m.label}: <strong className="font-mono">{m.value}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Phương án thi công đã duyệt */}
                {task.workPlan && (
                  <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200 text-xs">
                    <span className="font-semibold text-slate-800">Phương án thi công: </span>
                    <span className="text-slate-600">{task.workPlan}</span>
                  </div>
                )}

                {/* Lưu ý an toàn giao thông */}
                {task.safetyNotes && (
                  <div className="p-2 rounded-md bg-amber-50/60 border border-amber-200 text-xs text-amber-900">
                    <span className="font-semibold">Lưu ý ATGT: </span>
                    <span>{task.safetyNotes}</span>
                  </div>
                )}

                {/* Cảnh báo quá hạn thi công (SLA Overdue) */}
                {task.plannedDeadline && new Date() > new Date(task.plannedDeadline) && ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(task.status) && (
                  <div className="bg-rose-50 border border-rose-200 p-2.5 rounded-md text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-rose-800">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Đã quá hạn thi công ({new Date(task.plannedDeadline).toLocaleDateString('vi-VN')})</span>
                    </div>
                    {!isAdmin && !task.delayReason && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDelayTask(task);
                          setDelayReasonText('');
                        }}
                        className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-medium hover:bg-rose-700 transition-colors shadow-xs"
                      >
                        Báo lý do chậm
                      </button>
                    )}
                  </div>
                )}

                {/* Hiển thị lý do giải trình chậm tiến độ */}
                {task.delayReason && (
                  <div className="bg-slate-50 border border-slate-200 p-2 rounded-md text-[11px] text-slate-700">
                    <strong>Lý do chậm tiến độ:</strong> "{task.delayReason}"
                  </div>
                )}

                {/* Trạng thái yêu cầu thi công lại (Phân biệt rõ: Đang bắt làm lại vs Đang làm vs Đã làm xong đạt chuẩn) */}
                {Boolean(task.reworkCount && task.reworkCount > 0) && (
                  <>
                    {/* TRƯỜNG HỢP 1: Đang bị yêu cầu làm lại khẩn cấp (Chưa đạt) */}
                    {task.status === 'REWORK_REQUIRED' && (
                      <div className="bg-rose-50 border border-rose-300 p-2.5 rounded-md text-xs flex flex-col gap-1.5 shadow-2xs">
                        <div className="font-semibold flex items-center gap-1.5 text-rose-800">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Yêu cầu thi công lại khẩn cấp (Lần #{task.reworkCount})</span>
                        </div>
                        {task.reworkReason && (
                          <p className="text-rose-700 italic font-medium bg-rose-100/60 p-2 rounded border border-rose-200">
                            "{task.reworkReason}"
                          </p>
                        )}
                      </div>
                    )}

                    {/* TRƯỜNG HỢP 2: Đang triển khai khắc phục lại tại hiện trường */}
                    {['ASSIGNED', 'IN_PROGRESS'].includes(task.status) && (
                      <div className="bg-amber-50 border border-amber-300 p-2.5 rounded-md text-xs flex flex-col gap-1.5">
                        <div className="font-semibold flex items-center gap-1.5 text-amber-800">
                          <RefreshCw className="w-3.5 h-3.5 text-amber-600 shrink-0 animate-spin" />
                          <span>Đang khắc phục thi công lại (Lần #{task.reworkCount})</span>
                        </div>
                        {task.reworkReason && (
                          <p className="text-slate-600 italic">Chỉ đạo: "{task.reworkReason}"</p>
                        )}
                      </div>
                    )}

                    {/* TRƯỜNG HỢP 3: Đã khắc phục và nghiệm thu hoàn thành đạt chuẩn */}
                    {['RESOLVED', 'CLOSED'].includes(task.status) && (
                      <div className="bg-emerald-50/80 border border-emerald-200 p-2.5 rounded-md text-xs flex items-start gap-2 text-emerald-900 shadow-2xs">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-emerald-800 flex items-center gap-1.5">
                            <span>Đã khắc phục & nghiệm thu đạt chuẩn (Sau lần thi công lại #{task.reworkCount})</span>
                          </div>
                          {task.reworkReason && (
                            <p className="text-slate-600 text-[11px] mt-0.5 italic">
                              Đã xử lý dứt điểm theo chỉ đạo: "{task.reworkReason}"
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Thao tác thi công */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{task.createdAt ? new Date(task.createdAt).toLocaleDateString('vi-VN') : 'Mới giao'}</span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {/* Hành động dành riêng cho ADMIN - CHỈ XEM (ACTION VIEW) */}
                    {isAdmin ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setGalleryTask(task)}
                          className="p-1.5 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 transition-colors cursor-pointer"
                          title="Xem ảnh quá trình sửa chữa"
                        >
                          <Camera className="w-4 h-4 text-amber-600" />
                        </button>
                        <Link
                          to={`/incidents/${task.id}`}
                          className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-blue-600 transition-colors shrink-0 shadow-2xs"
                          title="Xem toàn văn hồ sơ & chi tiết tiến độ"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                      </div>
                    ) : (
                      /* Hành động dành cho Kỹ thuật viên (STAFF) */
                      <>
                        {task.status === 'ASSIGNED' && (
                          <button
                            onClick={() => handleStartConstruction(task.id)}
                            className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs"
                          >
                            <Hammer className="w-3.5 h-3.5" />
                            <span>Bắt đầu thi công</span>
                          </button>
                        )}

                        {['IN_PROGRESS', 'REWORK_REQUIRED'].includes(task.status) && (
                          <>
                            <button
                              onClick={() => {
                                setSelectedEvidenceTask(task);
                                setEvidenceStage('PROGRESS');
                              }}
                              className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium text-xs flex items-center gap-1 transition-colors"
                              title="Chụp ảnh lưu vết nhật ký thi công lúc chuẩn bị hoặc đang làm"
                            >
                              <Camera className="w-3.5 h-3.5 text-blue-600" />
                              <span>Ảnh tiến độ</span>
                            </button>
                            <button
                              onClick={() => handleOpenAcceptanceModal(task)}
                              className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Gửi kết quả & kiểm tra AI</span>
                            </button>
                          </>
                        )}

                        {['PENDING_ACCEPTANCE', 'PENDING_INSPECTION'].includes(task.status) && (
                          <span className="text-[11px] font-medium text-purple-700 bg-purple-50 px-2 py-1 rounded border border-purple-200">
                            Chờ quản trị viên kiểm tra
                          </span>
                        )}

                        {['RESOLVED', 'CLOSED'].includes(task.status) && (
                          <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-300 flex items-center gap-1.5 shadow-2xs">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Đã đóng phiếu</span>
                          </span>
                        )}

                        {buildGoogleMapsDirectionsUrl(task.latitude, task.longitude) && (
                          <a
                            href={buildGoogleMapsDirectionsUrl(task.latitude, task.longitude)!}
                            target="_blank"
                            rel="noreferrer"
                            className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-amber-50 text-slate-500 hover:text-amber-700 transition-colors shrink-0 shadow-2xs"
                            title="Mở chỉ đường Google Maps tới công trường"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <Link
                          to={`/incidents/${task.id}`}
                          className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-blue-600 transition-colors shrink-0 shadow-2xs"
                          title="Xem chi tiết hồ sơ"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <Pagination
            currentPage={page}
            totalPages={Math.ceil(filteredTasks.length / pageSize) || 1}
            totalElements={filteredTasks.length}
            pageSize={pageSize}
            onPageChange={(newPage) => setPage(newPage)}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(0);
            }}
          />
        </>
      )}

      {/* MODAL 1: CHỤP ẢNH TIẾN ĐỘ / NHẬT KÝ THI CÔNG (BEFORE_WORK, PROGRESS) */}
      {selectedEvidenceTask && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-lg border border-slate-200 shadow-xl overflow-hidden animate-in fade-in">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <Camera className="w-4 h-4 text-blue-600" />
                <span>Chụp ảnh tiến độ / Nhật ký thi công</span>
              </div>
              <button
                onClick={() => setSelectedEvidenceTask(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEvidence} className="p-6 flex flex-col gap-3.5 text-xs">
              <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200 text-slate-600">
                Lưu lại ảnh trong quá trình sửa chữa. Khi đã làm xong và muốn gửi kết quả nghiệm thu, bạn hãy dùng nút <strong>"Gửi kết quả & kiểm tra AI"</strong>.
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">Giai đoạn nhật ký *</label>
                <select
                  value={evidenceStage}
                  onChange={(e) => setEvidenceStage(e.target.value as EvidenceStage)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 font-medium text-slate-900"
                >
                  <option value="BEFORE_WORK">1. Trước khi sửa (Hiện trạng ban đầu, rào chắn)</option>
                  <option value="PROGRESS">2. Đang sửa chữa (Cào bóc móng, lu lèn đá, tưới nhựa)</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">Tệp ảnh chụp hiện trường *</label>
                <input
                  type="file"
                  required
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    if (e.target.files?.[0]) setEvidenceFile(e.target.files[0]);
                  }}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-medium text-slate-700">Ghi chú nhật ký (Tối thiểu 5 ký tự)</label>
                  {evidenceNotes.trim().length > 0 && (
                    <span className={`text-[10px] font-mono ${evidenceNotes.trim().length >= 5 ? 'text-emerald-600 font-semibold' : 'text-rose-500'}`}>
                      {evidenceNotes.trim().length}/5 ký tự
                    </span>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={evidenceNotes}
                  onChange={(e) => setEvidenceNotes(e.target.value)}
                  placeholder="Mô tả công việc tại mốc này (ví dụ: Đã tưới dính bám 0.5kg/m2, chuẩn bị thảm bê tông nhựa)..."
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 font-medium text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedEvidenceTask(null)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEvidence}
                  className="px-4 py-1.5 rounded-md bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isSubmittingEvidence ? 'Đang tải lên...' : 'Lưu nhật ký'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: NỘP HỒ SƠ NGHIỆM THU & QUÉT AI YOLOV8 */}
      {selectedAcceptanceTask && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white max-w-2xl w-full max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 shadow-2xl animate-in fade-in my-6">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span>Gửi kết quả sửa chữa & kiểm tra ảnh</span>
              </div>
              <button
                onClick={handleCloseAcceptanceModal}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAcceptance} className="p-6 flex flex-col gap-4 text-xs">
              <div className="p-3 bg-emerald-50/80 rounded-md border border-emerald-200 flex items-start gap-2.5 text-emerald-950">
                <Sparkles className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div className="leading-relaxed">
                  <strong>Kiểm tra tự động bằng AI:</strong> Khi gửi, hệ thống sẽ kiểm tra nhanh ảnh sau sửa chữa xem còn vết nứt hay ổ gà nào sót lại không trước khi chuyển quản trị viên duyệt.
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-md border border-slate-200 flex flex-col gap-1">
                <span className="font-semibold text-slate-800">Sự cố: {selectedAcceptanceTask.title}</span>
                <span className="text-slate-500 font-mono text-[11px]">Mã phiếu: {selectedAcceptanceTask.ticketCode}</span>
                {selectedAcceptanceTask.assignedTeamName && (
                  <span className="text-slate-600 text-[11px]">Tổ đội phụ trách: {selectedAcceptanceTask.assignedTeamName}</span>
                )}
              </div>

              {/* Xác thực GPS thực tế tại công trường khi hoàn thành */}
              <div className="p-3 bg-slate-50 rounded-md border border-slate-200 flex flex-col gap-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    Tọa độ GPS nghiệm thu thực địa:
                  </span>
                  <button
                    type="button"
                    disabled={isGettingAcceptanceGps}
                    onClick={handleGetAcceptanceGps}
                    className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 flex items-center gap-1 font-medium transition-colors disabled:opacity-50"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>{isGettingAcceptanceGps ? 'Đang định vị...' : 'Lấy GPS hiện tại'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">Vĩ độ (Latitude)</label>
                    <input
                      type="number"
                      step="any"
                      value={acceptanceLatitude ?? ''}
                      onChange={(e) => setAcceptanceLatitude(parseFloat(e.target.value) || undefined)}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-slate-300 font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Kinh độ (Longitude)</label>
                    <input
                      type="number"
                      step="any"
                      value={acceptanceLongitude ?? ''}
                      onChange={(e) => setAcceptanceLongitude(parseFloat(e.target.value) || undefined)}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-slate-300 font-mono text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Xác nhận vật tư thực tế đã sử dụng so với dự toán khảo sát */}
              <div className="p-3 bg-blue-50/70 rounded-md border border-blue-200 flex flex-col gap-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-semibold text-blue-950 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-blue-600" />
                    <span>Vật tư thực tế đã dùng (so với dự kiến):</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAcceptanceMaterials((prev) => [...prev, { label: '', value: '', note: '' }])
                    }
                    className="px-2 py-0.5 rounded bg-white text-blue-700 border border-blue-200 hover:bg-blue-50 text-[11px] font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Thêm vật tư thực dùng
                  </button>
                </div>

                {acceptanceMaterials.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    {acceptanceMaterials.map((m, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-white p-1.5 rounded border border-blue-100">
                        <input
                          type="text"
                          value={m.label}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAcceptanceMaterials((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                            );
                          }}
                          placeholder="Tên vật tư / thiết bị..."
                          className="col-span-6 px-2 py-1 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-900"
                        />
                        <input
                          type="text"
                          value={m.value}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAcceptanceMaterials((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, value: val } : item))
                            );
                          }}
                          placeholder="Số lượng thực dùng"
                          className="col-span-3 px-2 py-1 rounded bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-900"
                        />
                        <input
                          type="text"
                          value={m.note || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAcceptanceMaterials((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, note: val } : item))
                            );
                          }}
                          placeholder="Ghi chú"
                          className="col-span-2 px-2 py-1 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAcceptanceMaterials((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 flex items-center justify-center p-1 rounded text-rose-600 hover:bg-rose-50"
                          title="Xóa dòng"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-blue-800/80 italic">
                    Chưa có danh mục vật tư định sẵn; bấm "Thêm vật tư thực dùng" nếu cần khai báo khối lượng đã sử dụng.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">
                  Ảnh hiện trường sau khi sửa xong * <span className="text-emerald-600 font-semibold">(Cần có để kiểm tra)</span>
                </label>
                <input
                  type="file"
                  required
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      const f = e.target.files[0];
                      setAcceptanceFile(f);
                      if (acceptancePreview) URL.revokeObjectURL(acceptancePreview);
                      setAcceptancePreview(URL.createObjectURL(f));
                    }
                  }}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
                />

                {acceptancePreview && (
                  <div className="mt-2.5 relative rounded-md overflow-hidden border border-slate-200 bg-slate-100 aspect-video max-h-48 flex items-center justify-center">
                    <img src={acceptancePreview} alt="Xem trước ảnh nghiệm thu" className="max-h-full max-w-full object-contain" />
                    <span className="absolute bottom-2 right-2 bg-slate-900/80 text-white text-[10px] px-2 py-0.5 rounded backdrop-blur-xs font-mono">
                      Ảnh hoàn thiện chờ AI quét
                    </span>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-medium text-slate-700">Báo cáo kết quả xử lý & Ghi chú nghiệm thu *</label>
                  <span className={`text-[10px] font-mono ${acceptanceNotes.trim().length >= 15 ? 'text-emerald-600 font-semibold' : 'text-rose-500'}`}>
                    {acceptanceNotes.trim().length}/15 ký tự tối thiểu
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={acceptanceNotes}
                  required
                  minLength={15}
                  onChange={(e) => setAcceptanceNotes(e.target.value)}
                  placeholder="Xác nhận hoàn thành các hạng mục, bề mặt êm thuận, an toàn giao thông..."
                  className={`w-full px-3 py-2 rounded-md bg-white border font-medium text-slate-900 ${
                    acceptanceNotes.trim().length > 0 && acceptanceNotes.trim().length < 15
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleCloseAcceptanceModal}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAcceptance}
                  className="px-4 py-2 rounded-md bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isSubmittingAcceptance ? 'Đang kiểm tra & gửi...' : 'Kiểm tra & gửi kết quả'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Báo Cáo Chậm Tiến Độ (Overdue SLA) */}
      {selectedDelayTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-lg w-full p-5 shadow-xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-rose-700">
                <Clock className="w-4 h-4" />
                <h3 className="font-semibold text-sm">Báo cáo lý do chậm tiến độ thi công</h3>
              </div>
              <button
                onClick={() => setSelectedDelayTask(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDelaySubmit} className="flex flex-col gap-3.5 text-xs">
              <div className="p-3 bg-rose-50 rounded-md border border-rose-200 text-rose-900 text-xs">
                Công trình đã quá hạn dự kiến. Bạn hãy ghi ngắn gọn lý do để đội điều phối nắm thông tin và hỗ trợ xử lý nhé.
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">Lý do chậm tiến độ * (Tối thiểu 10 ký tự)</label>
                <textarea
                  value={delayReasonText}
                  onChange={(e) => setDelayReasonText(e.target.value)}
                  rows={3}
                  required
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent leading-relaxed text-slate-900 font-medium"
                  placeholder="Ví dụ: Hiện trường mưa lớn kéo dài không thể thảm nhựa nóng, hoặc vướng công trình ngầm cấp thoát nước..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedDelayTask(null)}
                  className="px-3.5 py-1.5 rounded-md text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors font-medium cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDelay}
                  className="px-4 py-1.5 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-700 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingDelay ? 'Đang gửi...' : 'Gửi lý do chậm'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thẩm định Nghiệm thu Hoàn công (Dành cho Admin) */}
      {reviewAcceptanceTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 my-6">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Kiểm tra kết quả sửa chữa #{reviewAcceptanceTask.ticketCode}
                  </h3>
                  <p className="text-xs text-slate-500">
                    So sánh ảnh Trước / Sau khi sửa để quyết định đóng hồ sơ hoặc yêu cầu sửa lại
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReviewAcceptanceTask(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-4 text-xs">
              {/* So sánh ảnh Trước vs Sau */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-700">Ảnh hiện trường ban đầu (Trước):</span>
                  <img
                    src={reviewAcceptanceTask.imageUrl}
                    alt="Hiện trường ban đầu"
                    className="w-full h-44 object-cover rounded-lg border border-slate-200"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-700">Ảnh sau khi sửa xong (Sau):</span>
                  <img
                    src={reviewAcceptanceTask.resolution?.proofImageUrl || reviewAcceptanceTask.imageUrl}
                    alt="Nghiệm thu hoàn thành"
                    className="w-full h-44 object-cover rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              {/* Thông tin thi công & Ghi chú từ đội thi công */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-slate-600">
                  <span>Đội thi công: <strong className="text-slate-900">{reviewAcceptanceTask.assignedTeamName || 'Đội Thi công'}</strong></span>
                  <span>Phụ trách: <strong className="text-slate-900">{reviewAcceptanceTask.assignment?.assignedToStaffName || 'Kỹ thuật viên'}</strong></span>
                </div>
                {reviewAcceptanceTask.resolution?.aiVerificationStatus && (
                  <div className={`p-2 rounded font-medium flex items-center gap-1.5 ${
                    reviewAcceptanceTask.resolution.aiVerificationStatus === 'AI_VERIFIED_CLEAN' || reviewAcceptanceTask.resolution.aiVerificationStatus === 'VERIFIED_CLEAN'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}>
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Kiểm tra ảnh bằng AI: {reviewAcceptanceTask.resolution.aiVerificationNotes || (reviewAcceptanceTask.resolution.aiVerificationStatus === 'AI_VERIFIED_CLEAN' || reviewAcceptanceTask.resolution.aiVerificationStatus === 'VERIFIED_CLEAN' ? 'Mặt đường đã sửa đạt yêu cầu' : 'Có thể vẫn còn hư hỏng sót lại')}</span>
                  </div>
                )}
                <div className="text-slate-700 mt-1">
                  <strong>Ghi chú hoàn thành từ đội thi công:</strong>
                  <p className="italic mt-0.5">"{reviewAcceptanceTask.resolution?.notes || 'Chưa có ghi chú thêm.'}"</p>
                </div>
              </div>

              {/* Đối chiếu Dự toán khảo sát vs Vật tư thực tế thi công */}
              {(() => {
                const actualItems = parseMaterialsJson(reviewAcceptanceTask.resolution?.actualMaterialsJson);
                const plannedItems = reviewAcceptanceTask.inspection && !reviewAcceptanceTask.inspection.noDamageFound
                  ? resolveBoQMaterials(
                      calculateBoQ({
                        category: reviewAcceptanceTask.inspection.confirmedCategory || reviewAcceptanceTask.category,
                        sizeStr: reviewAcceptanceTask.inspection.estimatedSize,
                      }),
                      reviewAcceptanceTask.inspection.boqMaterialsJson
                    ).items
                  : [];
                if (actualItems.length === 0 && plannedItems.length === 0) return null;

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {plannedItems.length > 0 && (
                      <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 flex flex-col gap-1.5">
                        <span className="font-semibold text-blue-950 flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-blue-600" />
                          <span>Dự toán khảo sát đã duyệt:</span>
                        </span>
                        <div className="flex flex-col gap-1">
                          {plannedItems.map((m, idx) => (
                            <div key={idx} className="flex items-center justify-between gap-2 text-[11px] bg-white px-2 py-1 rounded border border-blue-100">
                              <span className="text-slate-600 truncate">{m.label}</span>
                              <span className="font-mono font-semibold text-slate-900 shrink-0">{m.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {actualItems.length > 0 && (
                      <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 flex flex-col gap-1.5">
                        <span className="font-semibold text-emerald-950 flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Thực tế đội thi công đã dùng:</span>
                        </span>
                        <div className="flex flex-col gap-1">
                          {actualItems.map((m, idx) => (
                            <div key={idx} className="flex items-center justify-between gap-2 text-[11px] bg-white px-2 py-1 rounded border border-emerald-100">
                              <span className="text-slate-600 truncate">{m.label}</span>
                              <span className="font-mono font-semibold text-emerald-800 shrink-0">{m.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Lựa chọn quyết định của Admin */}
              <div className="flex flex-col gap-2">
                <label className="font-bold text-slate-800">Quyết định của quản trị viên:</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAdminDecision('APPROVE')}
                    className={`p-3 rounded-lg border flex items-center gap-2.5 transition-all text-left ${
                      adminDecision === 'APPROVE'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-400'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${adminDecision === 'APPROVE' ? 'bg-emerald-600 text-white' : 'border border-slate-300'}`}>
                      {adminDecision === 'APPROVE' && <Check className="w-3 h-3" />}
                    </div>
                    <div>
                      <span className="font-bold block text-xs">Đạt yêu cầu</span>
                      <span className="text-[10px] text-slate-500">Đóng hồ sơ hoàn tất</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdminDecision('REWORK')}
                    className={`p-3 rounded-lg border flex items-center gap-2.5 transition-all text-left ${
                      adminDecision === 'REWORK'
                        ? 'border-rose-500 bg-rose-50 text-rose-900 ring-2 ring-rose-400'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${adminDecision === 'REWORK' ? 'bg-rose-600 text-white' : 'border border-slate-300'}`}>
                      {adminDecision === 'REWORK' && <Check className="w-3 h-3" />}
                    </div>
                    <div>
                      <span className="font-bold block text-xs">Yêu cầu sửa lại</span>
                      <span className="text-[10px] text-slate-500">Chuyển lại đội thi công sửa tiếp</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Chỉ dẫn làm lại nếu REWORK */}
              {adminDecision === 'REWORK' && (
                <div className="p-3 bg-rose-50 rounded-lg border border-rose-300 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-rose-900">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <span>Ghi chú những chỗ cần sửa lại *:</span>
                  </div>
                  <textarea
                    rows={2}
                    value={reworkInstructions}
                    onChange={(e) => setReworkInstructions(e.target.value)}
                    placeholder="Ví dụ: Mép vá chưa phẳng êm thuận, nhựa đường đầm lèn chưa đủ độ chặt K98..."
                    className="w-full px-2.5 py-1.5 rounded bg-white border border-rose-300 text-xs text-slate-900 focus:outline-hidden"
                  />
                </div>
              )}

              {/* Ý kiến thẩm định */}
              <div>
                <label className="font-medium text-slate-700 block mb-1">Ghi chú kết quả kiểm tra:</label>
                <input
                  type="text"
                  value={acceptanceNotesAdmin}
                  onChange={(e) => setAcceptanceNotesAdmin(e.target.value)}
                  placeholder="Nhập nhận xét của bạn (nếu có)..."
                  className="w-full px-3 py-1.5 rounded-md border border-slate-300 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                <Link
                  to={`/incidents/${reviewAcceptanceTask.id}`}
                  className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium text-xs"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Xem chi tiết hồ sơ gốc</span>
                </Link>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewAcceptanceTask(null)}
                    className="px-3.5 py-1.5 rounded-md text-slate-600 hover:bg-slate-100"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingAdminReview}
                    onClick={handleAdminReviewAcceptance}
                    className={`px-4 py-1.5 rounded-md text-white font-medium text-xs shadow-xs flex items-center gap-1.5 ${
                      adminDecision === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{isSubmittingAdminReview ? 'Đang xử lý...' : adminDecision === 'APPROVE' ? 'Xác nhận đạt' : 'Gửi yêu cầu sửa lại'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thư viện Bằng chứng ảnh & Tiến độ công trình (Gallery) */}
      {galleryTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 my-6">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Ảnh hiện trường #{galleryTask.ticketCode}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Xem toàn bộ ảnh Trước, Đang sửa, Sau sửa và Sửa lại
                  </p>
                </div>
              </div>
              <button
                onClick={() => setGalleryTask(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-4 text-xs">
              {/* Ảnh người dân ban đầu */}
              <div>
                <span className="font-semibold text-slate-800 block mb-1.5">1. Ảnh người dân phản ánh ban đầu:</span>
                <a href={galleryTask.imageUrl} target="_blank" rel="noreferrer" className="inline-block">
                  <img src={galleryTask.imageUrl} alt="Ảnh người dân" className="w-44 h-32 object-cover rounded-lg border border-slate-200 hover:opacity-90" />
                </a>
              </div>

              {/* Ảnh khảo sát nếu có */}
              {galleryTask.inspection?.inspectionPhotos && galleryTask.inspection.inspectionPhotos.length > 0 && (
                <div>
                  <span className="font-semibold text-slate-800 block mb-1.5">
                    2. Ảnh đo đạc thực tế của Tổ Khảo sát ({galleryTask.inspection.inspectionPhotos.length} ảnh):
                  </span>
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {galleryTask.inspection.inspectionPhotos.map((photo, idx) => (
                      <a key={idx} href={photo} target="_blank" rel="noreferrer" className="shrink-0">
                        <img src={photo} alt={`Ảnh khảo sát ${idx + 1}`} className="w-32 h-24 object-cover rounded-lg border border-slate-200 hover:opacity-90" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Ảnh hoàn thành nghiệm thu */}
              {galleryTask.resolution?.proofImageUrl && (
                <div>
                  <span className="font-semibold text-slate-800 block mb-1.5">3. Ảnh sau khi sửa xong:</span>
                  <a href={galleryTask.resolution.proofImageUrl} target="_blank" rel="noreferrer" className="inline-block">
                    <img
                      src={galleryTask.resolution.proofImageUrl}
                      alt="Ảnh nghiệm thu"
                      className="w-44 h-32 object-cover rounded-lg border border-emerald-300 hover:opacity-90"
                    />
                  </a>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <Link
                  to={`/incidents/${galleryTask.id}`}
                  className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-700 font-medium text-xs"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Xem hồ sơ chi tiết đầy đủ</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setGalleryTask(null)}
                  className="px-4 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer transition-colors"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
