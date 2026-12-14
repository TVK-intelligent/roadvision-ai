import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { incidentApi } from '../services/incidentApi';
import { getApiErrorMessage } from '../services/axiosClient';
import { Incident, IncidentStatus, Category, Severity } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Pagination } from '../components/Pagination';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/ui/PageHeader';
import { FilterBar } from '../components/ui/FilterBar';
import { EmptyState } from '../components/ui/EmptyState';
import { TaskMapView } from '../components/TaskMapView';
import { MapPicker } from '../components/MapPicker';
import {
  calculateBoQ,
  formatEstimatedSizeString,
  parseDimensionsFromSizeString,
  resolveBoQMaterials,
  serializeCustomBoQMaterials,
  BoQBreakdownItem,
  RepairMode,
  ObstacleSubType,
} from '../utils/boqCalculator';
import {
  buildGoogleMapsDirectionsUrl,
  notifyTasksUpdated,
  TASKS_UPDATED_EVENT,
} from '../utils/roleHelpers';
import {
  Search,
  LayoutGrid,
  Map as MapIcon,
  Printer,
  Compass,
  CheckCircle2,
  Clock,
  FileCheck,
  MapPin,
  X,
  Send,
  Navigation,
  AlertCircle,
  Calculator,
  Eye,
  ShieldCheck,
  UserCheck,
  AlertTriangle,
  FileText,
  Check,
  RotateCcw,
  Users,
  Wrench,
  ShieldAlert,
  Ruler,
  ExternalLink,
  HardHat,
  Layers,
  Package,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';

const SOLUTION_PRESETS: Record<string, string[]> = {
  POTHOLE: [
    'Cào bóc 4-7cm, tưới nhựa dính bám 0.5kg/m2, thảm bù BTN C12.5 đầm lèn K98 đảm bảo êm thuận',
    'Vá nguội khẩn cấp bằng Carboncor Asphalt đảm bảo an toàn giao thông trước giờ cao điểm',
    'Đào xử lý móng cấp phối đá dăm loại 1, đầm chặt K98 và thảm bù 2 lớp BTN C19 và C12.5'
  ],
  ROAD_CRACK: [
    'Cắt mở rộng rãnh chữ V, làm sạch bằng máy nén khí, quét lớp lót, rót matit chèn khe Polyurethane đạt chuẩn',
    'Dán màng sợi thủy tinh chống nứt phản áp kết hợp cào bóc thảm bù lớp mặt BTN polymer',
    'Tưới nhũ tương nhựa đường thấm bám và rải cát mịn trám kín các khe nứt chân chim diện rộng'
  ],
  ROAD_OBSTACLE: [
    'Huy động máy cưa xẻ phân đoạn thân cành cây ngã, dùng xe cẩu giải phóng lòng đường, chở phế thải dọn sạch',
    'Thu gom vỏ lốp xe nổ, lốp giữ chỗ lấn chiếm, vận chuyển dọn sạch khỏi lòng đường đảm bảo an toàn lưu thông',
    'Thu dọn toàn bộ thùng xốp, sọt nhựa, bàn ghế lấn chiếm lòng lề đường, giải phóng tĩnh không thông thoáng',
    'Dựng lại cọc tiêu rào chắn cảnh báo xô lệch, thu dọn đất đá sạt trượt rơi vãi, bảo đảm an toàn lưu thông'
  ],
  ROAD_FLOODING: [
    'Bố trí rào chắn và biển báo cấm xe ngập sâu, khơi thông rác hố ga thu nước, bơm dã chiến công suất lớn',
    'Nạo vét bùn đất và rác ứ đọng tại rãnh thoát nước dọc tuyến, hoàn trả khả năng tiêu thoát tự nhiên',
    'Lắp đặt máy bơm chìm dã chiến công suất lớn bơm cưỡng bức thoát nước qua lưu vực lân cận'
  ],
  COMPLEX_DAMAGE: [
    'Phân luồng tạm, xử lý đồng thời điểm ngập/thoát nước và vá bù kết cấu mặt đường xuống cấp nặng',
    'Giải tỏa vật cản kết hợp cào bóc, bù cấp phối đá dăm K98 và thảm mặt bê tông nhựa C12.5'
  ],
  OTHER: [
    'Thay thế nắp gang hố ga chịu lực tải trọng 40 tấn, gia cố cổ hố ga bằng bê tông mác 250',
    'Tháo dỡ tấm đan vỉa hè vỡ, lát lại gạch terrazzo phẳng êm, hoàn trả mỹ quan đô thị',
    'Gia cố khắc phục sạt lở lề đường bằng rọ đá và hoàn trả kết cấu hạ tầng đồng bộ'
  ]
};

const getCategoryMeta = (cat?: string) => {
  switch (cat) {
    case 'POTHOLE':
      return { label: 'Ổ gà & Hố sụt', bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200' };
    case 'ROAD_CRACK':
      return { label: 'Vết nứt mặt đường', bg: 'bg-sky-50', text: 'text-sky-800', border: 'border-sky-200' };
    case 'ROAD_OBSTACLE':
      return { label: 'Chướng ngại vật & Cây đổ', bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200' };
    case 'ROAD_FLOODING':
      return { label: 'Điểm ngập úng lòng đường', bg: 'bg-blue-50', text: 'text-blue-800', border: 'border-blue-200' };
    case 'COMPLEX_DAMAGE':
      return { label: 'Hư hỏng phức hợp', bg: 'bg-purple-50', text: 'text-purple-800', border: 'border-purple-200' };
    default:
      return { label: cat || 'Hư hỏng mặt đường', bg: 'bg-slate-50', text: 'text-slate-800', border: 'border-slate-200' };
  }
};

const getSeverityDisplay = (sev?: string) => {
  switch (sev) {
    case 'CRITICAL':
      return { label: 'Khẩn cấp', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', dot: 'bg-rose-500 animate-pulse' };
    case 'HIGH':
      return { label: 'Nghiêm trọng', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' };
    case 'MEDIUM':
      return { label: 'Trung bình', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', dot: 'bg-blue-500' };
    case 'LOW':
    default:
      return { label: 'Mức độ nhẹ', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' };
  }
};

const formatTrafficImpact = (impact?: string) => {
  if (!impact) return null;
  const upper = impact.trim().toUpperCase();
  if (upper === 'CRITICAL') {
    return {
      label: 'Ảnh hưởng giao thông: Rất nghiêm trọng (Gây tê liệt)',
      color: 'bg-rose-50 text-rose-800 border-rose-300',
    };
  }
  if (upper === 'HIGH') {
    return {
      label: 'Ảnh hưởng giao thông: Cao (Cản trở làn xe chính)',
      color: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }
  if (upper === 'MEDIUM') {
    return {
      label: 'Ảnh hưởng giao thông: Trung bình (Xe di chuyển chậm)',
      color: 'bg-yellow-50 text-yellow-800 border-yellow-300',
    };
  }
  if (upper === 'LOW') {
    return {
      label: 'Ảnh hưởng giao thông: Thấp (Lưu thông bình thường)',
      color: 'bg-slate-50 text-slate-700 border-slate-300',
    };
  }
  return {
    label: impact.startsWith('Ảnh hưởng') ? impact : `Ảnh hưởng giao thông: ${impact}`,
    color: 'bg-amber-50 text-amber-800 border-amber-300',
  };
};

const getDimensionInputLabels = (category: Category | string, obstacleSubType: ObstacleSubType) => {
  switch (category) {
    case 'ROAD_OBSTACLE':
      if (obstacleSubType === 'TIRE') {
        return {
          title: 'Quy mô Lốp xe nổ / Vỏ lốp rơi vãi trên lòng đường:',
          lLabel: 'Chiều dài phạm vi rơi vãi (m)',
          wLabel: 'Bề rộng lấn chiếm lòng đường (m)',
          dLabel: 'Chiều cao / Kích thước vỏ lốp (cm)',
        };
      }
      if (obstacleSubType === 'DEBRIS') {
        return {
          title: 'Quy mô Thùng xốp / Sọt nhựa / Bàn ghế lấn chiếm lòng lề đường:',
          lLabel: 'Chiều dài phạm vi lấn chiếm (m)',
          wLabel: 'Bề rộng chiếm dụng lòng đường (m)',
          dLabel: 'Chiều cao đống vật cản (cm)',
        };
      }
      if (obstacleSubType === 'BARRIER') {
        return {
          title: 'Quy mô Cọc tiêu / Rào chắn xô lệch / Đất đá rơi vãi:',
          lLabel: 'Chiều dài đoạn bị ảnh hưởng (m)',
          wLabel: 'Bề rộng tràn lòng đường (m)',
          dLabel: 'Chiều cao cọc / Độ dày đất đá (cm)',
        };
      }
      return {
        title: 'Quy mô Cây xanh ngã đổ / Cành cây gãy chắn đường:',
        lLabel: 'Chiều dài thân cây / cành (m)',
        wLabel: 'Bề rộng làn bị chắn (m)',
        dLabel: 'Đường kính thân cây (cm)',
      };
    case 'ROAD_CRACK':
      return {
        title: 'Thông số đo đạc vết nứt rạn mặt đường:',
        lLabel: 'Chiều dài vệt nứt (m)',
        wLabel: 'Bề rộng rạn nứt / vùng rạn (m)',
        dLabel: 'Độ sâu khe nứt (cm)',
      };
    case 'ROAD_FLOODING':
      return {
        title: 'Phạm vi ngập úng & Mực nước ngập sâu:',
        lLabel: 'Chiều dài đoạn ngập (m)',
        wLabel: 'Bề rộng vùng ngập (m)',
        dLabel: 'Mực nước ngập sâu (cm)',
      };
    case 'COMPLEX_DAMAGE':
    case 'OTHER':
      return {
        title: 'Thông số đo đạc hư hỏng kết cấu hạ tầng:',
        lLabel: 'Chiều dài (m)',
        wLabel: 'Chiều rộng (m)',
        dLabel: 'Độ sâu / Chiều cao (cm)',
      };
    case 'POTHOLE':
    default:
      return {
        title: 'Thông số đo đạc kích thước hiện trường (Ổ gà / Hố sụt):',
        lLabel: 'Chiều dài (m)',
        wLabel: 'Chiều rộng (m)',
        dLabel: 'Độ sâu (cm)',
      };
  }
};

export const InspectionTasksPage: React.FC = () => {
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

  // Modal Báo cáo khảo sát hiện trường (Giai đoạn 4 - Dành cho Staff)
  const [selectedSurveyTask, setSelectedSurveyTask] = useState<Incident | null>(null);
  const [surveyLatitude, setSurveyLatitude] = useState<number>(21.0285);
  const [surveyLongitude, setSurveyLongitude] = useState<number>(105.8542);
  const [confirmedCategory, setConfirmedCategory] = useState<Category>('POTHOLE');
  const [obstacleSubType, setObstacleSubType] = useState<ObstacleSubType>('TREE');
  const [actualSeverity, setActualSeverity] = useState<Severity>('HIGH');
  const [estimatedLengthM, setEstimatedLengthM] = useState<number>(1.2);
  const [estimatedWidthM, setEstimatedWidthM] = useState<number>(0.8);
  const [estimatedDepthCm, setEstimatedDepthCm] = useState<number>(6.0);
  const [repairMode, setRepairMode] = useState<RepairMode>('CARBONCOR');
  const [customMaterials, setCustomMaterials] = useState<BoQBreakdownItem[] | null>(null);
  const [isEditingMaterials, setIsEditingMaterials] = useState<boolean>(false);
  const [noDamageFound, setNoDamageFound] = useState<boolean>(false);
  const [reasonNoDamage, setReasonNoDamage] = useState<string>('');
  const [showSurveyMapPicker, setShowSurveyMapPicker] = useState<boolean>(false);
  const [trafficImpact, setTrafficImpact] = useState<string>('HIGH');
  const [proposedSolution, setProposedSolution] = useState<string>('');
  const [surveyNotes, setSurveyNotes] = useState<string>('');
  const [gpsAccuracy, setGpsAccuracy] = useState<number>(3.5);
  const [retainedInspectionPhotos, setRetainedInspectionPhotos] = useState<string[]>([]);
  const [surveyPhotos, setSurveyPhotos] = useState<File[]>([]);
  const [surveyPhotoPreviews, setSurveyPhotoPreviews] = useState<string[]>([]);
  const [isSubmittingSurvey, setIsSubmittingSurvey] = useState<boolean>(false);

  useEffect(() => {
    const urls = surveyPhotos.map((file) => URL.createObjectURL(file));
    setSurveyPhotoPreviews(urls);
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [surveyPhotos]);

  // Modal Thẩm định & Duyệt phương án Khảo sát (Dành cho Admin)
  const [reviewTask, setReviewTask] = useState<Incident | null>(null);
  const [revisionNotes, setRevisionNotes] = useState<string>('');
  const [isRejectingSurvey, setIsRejectingSurvey] = useState<boolean>(false);
  const [isApprovingSurvey, setIsApprovingSurvey] = useState<boolean>(false);
  const [isRevisionMode, setIsRevisionMode] = useState<boolean>(false);

  const fetchTasks = (_targetPage = page, _targetSize = pageSize) => {
    setLoading(true);
    setFetchError(null);
    if (isAdmin) {
      // Admin: Giám sát toàn bộ các sự cố trong quy trình khảo sát
      incidentApi
        .fetchAllIncidents()
        .then((allIncidents) => {
          const inspectionRelated = allIncidents
            .filter((i) =>
              ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED'].includes(i.status) ||
              (i.inspection && (i.inspection.confirmedCategory != null || i.inspection.inspectionStatus === 'APPROVED'))
            )
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setTasks(inspectionRelated);
          setTotalPages(Math.ceil(inspectionRelated.length / pageSize) || 1);
          setTotalElements(inspectionRelated.length);
        })
        .catch((err) => {
          console.warn('Lỗi lấy danh sách khảo sát Admin:', err);
          setFetchError(getApiErrorMessage(err, 'Không thể tải danh sách nhiệm vụ khảo sát lúc này.'));
        })
        .finally(() => setLoading(false));
    } else {
      // Staff: Chỉ lấy nhiệm vụ khảo sát được phân công cho mình hoặc tổ đội khảo sát của mình
      incidentApi
        .fetchAllAssignedToMe()
        .then((allTasks) => {
          const inspectionRelated = allTasks
            .filter((i) => {
              const hasInspection =
                ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED'].includes(i.status) ||
                (i.inspection && (i.inspection.confirmedCategory != null || i.inspection.inspectionStatus === 'APPROVED'));
              if (!hasInspection) return false;
              if (user?.teamType === 'PATROL' || user?.teamType === 'CONSTRUCTION') return false;
              if (user?.teamId && i.inspectionTeamId && i.inspectionTeamId !== user.teamId) return false;
              return true;
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setTasks(inspectionRelated);
          setTotalPages(Math.ceil(inspectionRelated.length / pageSize) || 1);
          setTotalElements(inspectionRelated.length);
        })
        .catch((err) => {
          console.warn('Lỗi lấy danh sách khảo sát Staff:', err);
          setFetchError(getApiErrorMessage(err, 'Không thể tải danh sách nhiệm vụ khảo sát lúc này.'));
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

  // Admin duyệt phương án khảo sát
  const handleAdminApproveInspection = async (taskId: number) => {
    setIsApprovingSurvey(true);
    try {
      await incidentApi.approveInspection(taskId);
      toast.success('Đã duyệt kết quả khảo sát! Hồ sơ đã sẵn sàng để giao thi công.', 'Duyệt thành công');
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? {
          ...t,
          status: 'INSPECTED' as IncidentStatus,
          inspection: t.inspection ? { ...t.inspection, inspectionStatus: 'APPROVED' } : undefined
        } : t))
      );
      setReviewTask(null);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể phê duyệt phương án'), 'Thông báo');
    } finally {
      setIsApprovingSurvey(false);
    }
  };

  // Admin yêu cầu khảo sát lại / bổ sung
  const handleAdminRejectInspection = async (taskId: number) => {
    if (!revisionNotes || revisionNotes.trim().length < 5) {
      toast.warning('Bạn hãy ghi rõ nội dung cần khảo sát lại tối thiểu 5 ký tự nhé.', 'Thiếu nội dung');
      return;
    }
    setIsRejectingSurvey(true);
    try {
      await incidentApi.rejectInspectionReport(taskId, { reason: revisionNotes.trim() });
      toast.info('Đã gửi yêu cầu khảo sát lại tới tổ khảo sát!', 'Đã gửi yêu cầu');
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? {
          ...t,
          status: 'INSPECTING' as IncidentStatus,
          rejectionReason: revisionNotes.trim(),
          inspection: t.inspection ? { ...t.inspection, inspectionStatus: 'REVISE_REQUESTED', revisionReason: revisionNotes.trim() } : undefined
        } : t))
      );
      setReviewTask(null);
      setRevisionNotes('');
      setIsRevisionMode(false);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi yêu cầu khảo sát lại'), 'Thông báo');
    } finally {
      setIsRejectingSurvey(false);
    }
  };

  // Bắt đầu khảo sát
  const handleStartInspection = async (taskId: number) => {
    try {
      await incidentApi.startInspection(taskId);
      toast.info('Đã xác nhận có mặt tại hiện trường và bắt đầu đo đạc khảo sát!', 'Bắt đầu khảo sát');
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: 'INSPECTING' as IncidentStatus } : t))
      );
      notifyTasksUpdated();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể bắt đầu khảo sát'), 'Thông báo');
    }
  };

  // Mở modal lập biên bản (tự động khôi phục dữ liệu nháp / yêu cầu bổ sung nếu có)
  const handleOpenSurveyModal = (task: Incident) => {
    const insp = task.inspection;
    setSelectedSurveyTask(task);
    setSurveyLatitude(insp?.actualLatitude ?? task.latitude ?? 21.0285);
    setSurveyLongitude(insp?.actualLongitude ?? task.longitude ?? 105.8542);
    setGpsAccuracy(insp?.gpsAccuracy ?? 3.5);

    const cat = (insp?.confirmedCategory || task.category || 'POTHOLE') as Category;
    setConfirmedCategory(cat);
    setActualSeverity((insp?.actualSeverity || task.severity || 'HIGH') as Severity);
    setTrafficImpact(insp?.trafficImpact || 'HIGH');
    setNoDamageFound(Boolean(insp?.noDamageFound));
    setReasonNoDamage(insp?.reasonNoDamage || '');
    setShowSurveyMapPicker(false);
    setRetainedInspectionPhotos(
      insp?.inspectionPhotos ? insp.inspectionPhotos.filter((u) => Boolean(u && u.trim())) : []
    );
    setSurveyPhotos([]);

    let defaultL = 1.6;
    let defaultW = 0.8;
    let defaultD = 6.0;
    if (cat === 'ROAD_OBSTACLE') {
      defaultL = 4.5;
      defaultW = 2.5;
      defaultD = 40.0;
    } else if (cat === 'ROAD_CRACK') {
      defaultL = 6.0;
      defaultW = 0.12;
      defaultD = 3.0;
    } else if (cat === 'ROAD_FLOODING') {
      defaultL = 15.0;
      defaultW = 6.0;
      defaultD = 35.0;
    } else if (cat === 'OTHER' || cat === 'COMPLEX_DAMAGE') {
      defaultL = 1.5;
      defaultW = 1.0;
      defaultD = 10.0;
    }

    const parsed = insp?.estimatedSize ? parseDimensionsFromSizeString(insp.estimatedSize) : null;
    const l = parsed && parsed.length > 0 ? parsed.length : defaultL;
    const w = parsed && parsed.width > 0 ? parsed.width : defaultW;
    const d = parsed && parsed.depth > 0 ? parsed.depth : defaultD;

    setEstimatedLengthM(l);
    setEstimatedWidthM(w);
    setEstimatedDepthCm(d);

    let inferredMode: RepairMode = l * w <= 2.0 ? 'CARBONCOR' : 'HOT_BTN';
    if (insp?.estimatedSize?.toLowerCase().includes('btn')) {
      inferredMode = 'HOT_BTN';
    } else if (insp?.estimatedSize?.toLowerCase().includes('carboncor')) {
      inferredMode = 'CARBONCOR';
    }
    setRepairMode(inferredMode);

    if (insp?.boqMaterialsJson) {
      const initialBoq = calculateBoQ({
        category: cat,
        lengthM: l,
        widthM: w,
        depthCm: d,
        repairMode: inferredMode,
      });
      const resolved = resolveBoQMaterials(initialBoq, insp.boqMaterialsJson);
      setCustomMaterials(resolved.isCustom ? resolved.items : null);
    } else {
      setCustomMaterials(null);
    }
    setIsEditingMaterials(false);

    setProposedSolution(
      insp?.proposedSolution?.trim()
        ? insp.proposedSolution
        : SOLUTION_PRESETS[cat]?.[0] || SOLUTION_PRESETS.POTHOLE[0]
    );
    setSurveyNotes(insp?.notes ?? '');
  };

  const handleCategoryChange = (newCat: Category) => {
    setConfirmedCategory(newCat);
    setCustomMaterials(null);
    setIsEditingMaterials(false);
    const presets = SOLUTION_PRESETS[newCat] || SOLUTION_PRESETS.POTHOLE;
    setProposedSolution(presets[0]);
    if (newCat === 'ROAD_OBSTACLE') {
      setEstimatedLengthM(4.5);
      setEstimatedWidthM(2.5);
      setEstimatedDepthCm(40);
    } else if (newCat === 'ROAD_FLOODING') {
      setEstimatedLengthM(12.0);
      setEstimatedWidthM(5.0);
      setEstimatedDepthCm(30);
    } else if (newCat === 'ROAD_CRACK') {
      setEstimatedLengthM(6.0);
      setEstimatedWidthM(0.12);
      setEstimatedDepthCm(3.0);
    } else if (newCat === 'COMPLEX_DAMAGE' || newCat === 'OTHER') {
      setEstimatedLengthM(2.0);
      setEstimatedWidthM(1.5);
      setEstimatedDepthCm(10.0);
      setRepairMode('HOT_BTN');
    } else {
      setEstimatedLengthM(1.6);
      setEstimatedWidthM(0.8);
      setEstimatedDepthCm(6.0);
      setRepairMode('CARBONCOR');
    }
  };

  const handleGetLiveLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setSurveyLatitude(pos.coords.latitude);
          setSurveyLongitude(pos.coords.longitude);
          if (pos.coords.accuracy) {
            setGpsAccuracy(Math.round(pos.coords.accuracy * 10) / 10);
          }
          toast.success(`Đã lấy tọa độ GPS thực tế (Độ chính xác: ±${Math.round(pos.coords.accuracy || 3)}m)!`, 'Định vị GPS');
        },
        () => {
          toast.warning('Không thể truy cập GPS từ trình duyệt.');
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  };

  // Submit báo cáo khảo sát (Hỗ trợ nộp chính thức, Lưu nháp hoặc Báo không phát hiện hư hỏng)
  const handleSubmitSurvey = async (e?: React.FormEvent, submissionStatus: 'DRAFT' | 'SUBMITTED' = 'SUBMITTED') => {
    if (e) e.preventDefault();
    if (!selectedSurveyTask) return;

    const totalPhotosCount = retainedInspectionPhotos.length + surveyPhotos.length;

    if (submissionStatus === 'SUBMITTED') {
      // 1. Kiểm tra ảnh hiện trạng (Tính cả ảnh đã lưu ở bản nháp trước đó)
      if (totalPhotosCount === 0) {
        toast.warning('Bạn hãy tải lên ít nhất 1 ảnh chụp hiện trường nhé.', 'Thiếu ảnh hiện trường');
        return;
      }

      if (noDamageFound) {
        if (!reasonNoDamage || reasonNoDamage.trim().length < 10) {
          toast.warning('Bạn hãy ghi rõ lý do không phát hiện hư hỏng tối thiểu 10 ký tự nhé.', 'Thiếu lý do');
          return;
        }
      } else {
        // 2. Kiểm tra kích thước đo đạc
        if (!estimatedLengthM || estimatedLengthM <= 0) {
          toast.warning('Bạn hãy nhập chiều dài lớn hơn 0 nhé.', 'Kích thước chưa hợp lệ');
          return;
        }
        if (!estimatedWidthM || estimatedWidthM <= 0) {
          toast.warning('Bạn hãy nhập chiều rộng lớn hơn 0 nhé.', 'Kích thước chưa hợp lệ');
          return;
        }
        if (estimatedDepthCm === undefined || estimatedDepthCm < 0) {
          toast.warning('Độ sâu (cm) không được để trống hoặc nhỏ hơn 0 nhé.', 'Kích thước chưa hợp lệ');
          return;
        }

        // 3. Kiểm tra đề xuất phương án
        if (!proposedSolution || proposedSolution.trim().length < 10) {
          toast.warning('Bạn hãy ghi phương án xử lý tối thiểu 10 ký tự nhé.', 'Thiếu phương án');
          return;
        }

        // 4. Kiểm tra danh sách vật tư tùy chỉnh nếu cán bộ đã bật chế độ ghi đè
        if (customMaterials !== null) {
          const validCustomCount = customMaterials.filter(
            (m) => m.label.trim().length > 0 && m.value.trim().length > 0
          ).length;
          if (validCustomCount === 0) {
            toast.warning('Bạn hãy nhập ít nhất 1 vật tư hoặc bấm "Khôi phục gợi ý mặc định" nhé.', 'Thiếu thông tin vật tư');
            return;
          }
        }
      }
    }

    // Kiểm tra tọa độ GPS
    if (!surveyLatitude || !surveyLongitude || isNaN(surveyLatitude) || isNaN(surveyLongitude)) {
      toast.warning('Tọa độ GPS chưa hợp lệ nhé.', 'Lỗi GPS');
      return;
    }
    if (surveyLatitude < 8.0 || surveyLatitude > 24.0 || surveyLongitude < 102.0 || surveyLongitude > 110.0) {
      toast.warning('Tọa độ này nằm ngoài khu vực hỗ trợ.', 'Ngoài khu vực');
      return;
    }

    setIsSubmittingSurvey(true);
    try {
      const formattedEstimatedSize = noDamageFound
        ? 'Không phát hiện hư hỏng tại hiện trường'
        : estimatedLengthM > 0 && estimatedWidthM > 0
          ? formatEstimatedSizeString({
              category: confirmedCategory,
              lengthM: estimatedLengthM,
              widthM: estimatedWidthM,
              depthCm: estimatedDepthCm,
              repairMode,
            })
          : '';

      const serializedMaterials =
        !noDamageFound && customMaterials !== null
          ? serializeCustomBoQMaterials(customMaterials)
          : '';

      const dataPayload = {
        actualLatitude: surveyLatitude,
        actualLongitude: surveyLongitude,
        confirmedCategory,
        actualSeverity: noDamageFound ? 'LOW' : actualSeverity,
        estimatedSize: formattedEstimatedSize,
        trafficImpact: noDamageFound ? 'LOW' : (trafficImpact || 'HIGH'),
        proposedSolution: noDamageFound
          ? 'Đóng hồ sơ — Không phát sinh thi công sửa chữa'
          : proposedSolution.trim(),
        noDamageFound,
        reasonNoDamage: noDamageFound ? reasonNoDamage.trim() : undefined,
        boqMaterialsJson: serializedMaterials && serializedMaterials !== '[]' ? serializedMaterials : '',
        retainedPhotoUrls: retainedInspectionPhotos,
        notes: surveyNotes ? surveyNotes.trim() : '',
        gpsAccuracy,
        inspectionStatus: submissionStatus,
      };

      const fd = new FormData();
      fd.append('data', new Blob([JSON.stringify(dataPayload)], { type: 'application/json' }));
      surveyPhotos.forEach((file) => {
        fd.append('photos', file);
      });

      await incidentApi.submitInspectionReport(selectedSurveyTask.id, fd);
      if (submissionStatus === 'DRAFT') {
        toast.info('Đã lưu bản nháp khảo sát!', 'Đã lưu nháp');
      } else {
        toast.success('Đã gửi kết quả khảo sát! Quản trị viên sẽ xem và giao đội thi công.', 'Đã gửi khảo sát');
      }
      fetchTasks(page, pageSize);
      notifyTasksUpdated();
      setSelectedSurveyTask(null);
      setSurveyPhotos([]);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi báo cáo khảo sát'), 'Thông báo');
    } finally {
      setIsSubmittingSurvey(false);
    }
  };

  // 1. Chờ tiếp cận hiện trường (chưa đo đạc):
  const isAssigned = (t: Incident) =>
    t.status === 'INSPECTION_ASSIGNED' && (!t.inspection || !t.inspection.confirmedCategory);

  // 2. Đang đo đạc & khảo sát thực địa:
  const isInspecting = (t: Incident) =>
    t.status === 'INSPECTING';

  // 3. Đã lập biên bản kỹ thuật - Chờ Admin thẩm định:
  const isInspectionWaitingApproval = (t: Incident) =>
    t.status === 'INSPECTED' ||
    (!['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION', 'REWORK_REQUIRED', 'RESOLVED', 'CLOSED', 'REJECTED'].includes(t.status) &&
      Boolean(t.inspection && t.inspection.confirmedCategory != null));

  // 4. Đã thẩm định & Bàn giao sang Tổ thi công:
  const isTransferredToConstruction = (t: Incident) =>
    ['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'RESOLVED', 'CLOSED'].includes(t.status) &&
    Boolean(t.inspection && (t.inspection.confirmedCategory != null || t.inspection.inspectionStatus === 'APPROVED'));

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'INSPECTION_ASSIGNED' && !isAssigned(t)) return false;
    if (filter === 'INSPECTING' && !isInspecting(t)) return false;
    if (filter === 'INSPECTED' && !isInspectionWaitingApproval(t)) return false;
    if (filter === 'TRANSFERRED' && !isTransferredToConstruction(t)) return false;

    if (severityFilter !== 'ALL' && t.severity !== severityFilter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchTicket = t.ticketCode?.toLowerCase().includes(q);
      const matchTitle = t.title?.toLowerCase().includes(q);
      const matchAddr = t.address?.toLowerCase().includes(q);
      const matchTeam = t.inspectionTeamName?.toLowerCase().includes(q);
      if (!matchTicket && !matchTitle && !matchAddr && !matchTeam) return false;
    }

    return true;
  });

  const handlePrintSurveyReport = (task: Incident) => {
    const esc = (val?: string | number | null) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const confirmedCat = task.inspection?.confirmedCategory || task.category;
    const catLabel = getCategoryMeta(confirmedCat).label;
    const sevLabel = getSeverityDisplay(task.inspection?.actualSeverity || task.severity).label;
    const boq = calculateBoQ({
      category: confirmedCat,
      sizeStr: task.inspection?.estimatedSize,
    });
    const inspectedTime = task.inspection?.inspectedAt
      ? new Date(task.inspection.inspectedAt).toLocaleString('vi-VN')
      : new Date().toLocaleString('vi-VN');

    const win = window.open('', '_blank', 'width=860,height=720');
    if (!win) {
      toast.warning('Trình duyệt đang chặn cửa sổ in. Bạn hãy cho phép mở pop-up để in biên bản nhé.');
      return;
    }

    const resolvedMaterials = resolveBoQMaterials(boq, task.inspection?.boqMaterialsJson);
    const materialsHtml =
      !task.inspection?.noDamageFound && resolvedMaterials.items.length > 0
        ? `<div class="box"><strong>Định mức vật tư & thiết bị dự toán${
            resolvedMaterials.isCustom ? ' (Đã điều chỉnh thực địa)' : ' (Gợi ý mặc định)'
          }:</strong><ul>${resolvedMaterials.items
            .map((m) => `<li><strong>${esc(m.label)}:</strong> ${esc(m.value)}${m.note ? ` <em>(${esc(m.note)})</em>` : ''}</li>`)
            .join('')}</ul></div>`
        : '';

    const boqRowsHtml = task.inspection?.noDamageFound
      ? `<tr><th>Kết luận thực địa</th><td>Không phát hiện hư hỏng tại hiện trường (${esc(task.inspection.reasonNoDamage || 'Không phát sinh thi công')})</td></tr>`
      : `<tr><th>Kích thước & Diện tích</th><td>${esc(boq.dimensionLabel)} | S = ${esc(boq.areaStr)} | ${esc(boq.depthLabel)}</td></tr>
         <tr><th>${esc(boq.card3Title)}</th><td>${esc(boq.card3Value)} (${esc(boq.card3Sub)})</td></tr>`;

    win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Biên bản khảo sát ${esc(task.ticketCode)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; padding: 32px; line-height: 1.5; }
    .header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-start; }
    h1 { font-size: 18px; margin: 0 0 4px; text-transform: uppercase; }
    .sub { font-size: 12px; color: #475569; }
    .code { font-family: monospace; font-weight: bold; font-size: 14px; color: #1d4ed8; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; width: 220px; color: #334155; }
    .box { border: 1px solid #cbd5e1; background: #f8fafc; padding: 12px; border-radius: 6px; margin-top: 12px; font-size: 13px; }
    .box ul { margin: 6px 0 0 18px; padding: 0; }
    .sign { display: flex; justify-content: space-between; margin-top: 40px; font-size: 13px; text-align: center; }
    .sign > div { width: 42%; }
    @media print { body { padding: 16px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Biên bản khảo sát & đo đạc hiện trường</h1>
      <div class="sub">Hệ thống Quản lý Hạ tầng Giao thông RoadVision AI</div>
    </div>
    <div class="code">${esc(task.ticketCode)}</div>
  </div>
  <table>
    <tr><th>Tiêu đề sự cố</th><td>${esc(task.title)}</td></tr>
    <tr><th>Địa chỉ hiện trường</th><td>${esc(task.address || `${task.latitude}, ${task.longitude}`)}</td></tr>
    <tr><th>Tổ khảo sát thực hiện</th><td>${esc(task.inspectionTeamName || task.inspection?.inspectionTeamName || 'Tổ Khảo sát')}</td></tr>
    <tr><th>Cán bộ lập biên bản</th><td>${esc(task.inspection?.inspectorName || task.assignment?.assignedToStaffName || 'Cán bộ khảo sát')}</td></tr>
    <tr><th>Thời gian nộp biên bản</th><td>${esc(inspectedTime)}</td></tr>
    <tr><th>Phân loại & Mức độ</th><td>${esc(catLabel)} — Mức độ: ${esc(sevLabel)}</td></tr>
    ${boqRowsHtml}
  </table>
  <div class="box"><strong>Quy cách đo chi tiết:</strong><br/>${esc(task.inspection?.estimatedSize || 'Theo số đo thực địa')}</div>
  ${materialsHtml}
  <div class="box"><strong>Phương án kỹ thuật đề xuất:</strong><br/>${esc(task.inspection?.proposedSolution || 'Chưa cập nhật')}</div>
  <div class="box"><strong>Ghi chú an toàn & hiện trạng:</strong><br/>${esc(task.inspection?.notes || 'Không có ghi chú thêm')}</div>
  <div class="sign">
    <div><strong>Cán bộ khảo sát hiện trường</strong><br/><br/><br/>${esc(task.inspection?.inspectorName || '')}</div>
    <div><strong>Đại diện Ban Quản lý duyệt</strong><br/><br/><br/>${esc(task.inspection?.approvedByAdminName || '')}</div>
  </div>
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const dimLabels = getDimensionInputLabels(confirmedCategory, obstacleSubType);
  const liveBoq = calculateBoQ({
    category: confirmedCategory,
    lengthM: estimatedLengthM,
    widthM: estimatedWidthM,
    depthCm: estimatedDepthCm,
    repairMode,
    obstacleSubType,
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
        eyebrow={isAdmin ? 'Theo dõi khảo sát • Quản trị viên' : `Bước khảo sát • ${user?.teamName || 'Tổ khảo sát'}`}
        eyebrowIcon={<Compass className="w-4 h-4 text-teal-600" />}
        eyebrowClassName="text-teal-700"
        title={isAdmin ? 'Theo dõi khảo sát hiện trường' : 'Nhiệm vụ khảo sát hiện trường'}
        description={
          isAdmin
            ? 'Theo dõi các nhiệm vụ khảo sát của các đội, xem báo cáo đo đạc và duyệt phương án sửa chữa.'
            : 'Đến hiện trường kiểm tra, xác nhận vị trí GPS, chụp ảnh, đo kích thước và đề xuất phương án sửa chữa.'
        }
        rightContent={
          <div className="px-3.5 py-2 rounded-lg bg-teal-50 border border-teal-200 flex items-center gap-2">
            <span className="text-xs text-teal-800">{isAdmin ? 'Tổng nhiệm vụ khảo sát:' : 'Khảo sát được giao:'}</span>
            <span className="text-sm font-bold text-teal-900 font-mono leading-none">{totalElements}</span>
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
          activeColorClass="bg-teal-600 text-white border-teal-600"
          tabs={[
            { id: 'ALL', label: 'Tất cả nhiệm vụ khảo sát', count: tasks.length },
            { id: 'INSPECTION_ASSIGNED', label: 'Chờ tiếp cận hiện trường', count: tasks.filter(isAssigned).length },
            { id: 'INSPECTING', label: 'Đang đo đạc & khảo sát', count: tasks.filter(isInspecting).length },
            { id: 'INSPECTED', label: 'Đã lập biên bản chờ duyệt', count: tasks.filter(isInspectionWaitingApproval).length },
            { id: 'TRANSFERRED', label: 'Đã bàn giao thi công', count: tasks.filter(isTransferredToConstruction).length },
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
              placeholder="Tìm theo mã phiếu (#RC-...), tên đường, địa chỉ hoặc tổ khảo sát..."
              className="w-full h-9 pl-9 pr-8 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white text-slate-800"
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
                  viewMode === 'MAP' ? 'bg-white text-teal-700' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Bản đồ</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Danh Sách Nhiệm Vụ Khảo Sát */}
      {loading ? (
        <div className="py-16 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-teal-600 border-t-transparent mb-2"></div>
          <div className="text-xs font-medium">Đang tải danh sách nhiệm vụ khảo sát...</div>
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-6 h-6 text-teal-600" />}
          title="Không có nhiệm vụ khảo sát nào"
          description="Hiện tại không có sự cố nào cần khảo sát trong mục này hoặc tất cả đã được lập biên bản."
        />
      ) : viewMode === 'MAP' ? (
        <TaskMapView tasks={filteredTasks} mode="INSPECTION" />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {paginatedTasks.map((task) => {
              const isInspectedDone = task.status === 'INSPECTED';
              const isReviseRequested =
                task.inspection?.inspectionStatus === 'REVISE_REQUESTED' ||
                Boolean(task.rejectionReason && task.status === 'INSPECTING');

              return (
                <div
                  key={task.id}
                  className={`p-5 rounded-lg border shadow-xs flex flex-col justify-between gap-4 transition-colors ${
                    isReviseRequested
                      ? 'bg-amber-50/20 border-amber-300'
                      : isInspectedDone
                      ? 'bg-gradient-to-b from-teal-50/20 via-white to-white border-teal-300/80 hover:border-teal-400'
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
                        {isTransferredToConstruction(task) ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Đã bàn giao thi công
                          </span>
                        ) : (
                          <StatusBadge status={task.status} />
                        )}
                        {task.status === 'INSPECTED' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.2 rounded">
                            <Check className="w-3 h-3 text-teal-600" /> Báo cáo hoàn tất
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold text-sm text-slate-900 line-clamp-1">{task.title}</h3>
                      <div className="flex items-center gap-1 text-xs text-slate-500 line-clamp-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        <span>{task.address || `${task.latitude?.toFixed(4)}, ${task.longitude?.toFixed(4)}`}</span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-600 mt-1">
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                          Tổ: {task.inspectionTeamName || task.inspection?.inspectionTeamName || 'Tổ Khảo sát'}
                        </span>
                        {isAdmin && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                            Người khảo sát: {task.inspection?.inspectorName || task.assignment?.assignedToStaffName || 'Đang điều động'}
                          </span>
                        )}
                        {task.aiDetection?.confidence && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                            AI: {(task.aiDetection.confidence * 100).toFixed(0)}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                {/* Cảnh báo nếu Admin yêu cầu khảo sát lại / bổ sung số liệu */}
                {(task.inspection?.inspectionStatus === 'REVISE_REQUESTED' || (task.rejectionReason && task.status === 'INSPECTING')) && (
                  <div className="p-2.5 rounded-md bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Quản trị viên yêu cầu khảo sát lại:</span>
                    </div>
                    <p className="italic text-[11px] text-amber-900 font-medium">
                      "{task.inspection?.revisionReason || task.rejectionReason}"
                    </p>
                  </div>
                )}

                {/* Kết quả khảo sát đã có nếu trạng thái INSPECTED */}
                {task.inspection && task.inspection.inspectionStatus !== 'REVISE_REQUESTED' && (() => {
                  const cat = getCategoryMeta(task.inspection.confirmedCategory || task.category);
                  const sev = getSeverityDisplay(task.inspection.actualSeverity || task.severity);
                  return (
                    <div className="p-3 rounded-xl bg-gradient-to-r from-teal-50/70 via-sky-50/40 to-slate-50/60 border border-teal-200 text-xs flex flex-col gap-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap font-semibold">
                        <div className="flex items-center gap-1.5 text-slate-900">
                          <FileText className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>Biên bản hiện trường:</span>
                          <span className={`px-2 py-0.5 rounded-md text-[11px] border font-bold ${cat.bg} ${cat.text} ${cat.border}`}>
                            {cat.label}
                          </span>
                        </div>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${sev.bg} ${sev.text} ${sev.border}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${sev.dot}`} />
                          <span>Mức độ: {sev.label}</span>
                        </span>
                      </div>
                      {task.inspection.estimatedSize && (
                        <div className="text-[11px] font-mono text-blue-900 bg-white/90 p-1.5 rounded-lg border border-teal-100 leading-relaxed">
                          {task.inspection.estimatedSize}
                        </div>
                      )}
                      <p className="text-slate-700 text-[11px] line-clamp-2 italic">
                        "{task.inspection.proposedSolution || 'Đã ghi nhận hiện trạng và đề xuất xử lý hoàn trả mặt đường.'}"
                      </p>
                    </div>
                  );
                })()}

                {/* Thao tác khảo sát */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{task.createdAt ? new Date(task.createdAt).toLocaleDateString('vi-VN') : 'Mới giao'}</span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {/* Hành động dành riêng cho ADMIN - CHỈ XEM (ACTION VIEW) */}
                    {isAdmin ? (
                      <div className="flex items-center gap-2">
                        {(isInspectedDone || isTransferredToConstruction(task) || Boolean(task.inspection?.confirmedCategory)) && (
                          <button
                            onClick={() => {
                              setReviewTask(task);
                            }}
                            className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 text-blue-700 font-medium text-xs flex items-center gap-1.5 transition-colors border border-blue-200 shadow-2xs cursor-pointer"
                          >
                            <FileCheck className="w-3.5 h-3.5 text-blue-600" />
                            <span>Xem biên bản khảo sát</span>
                          </button>
                        )}
                        {task.status === 'INSPECTING' && (
                          <span className="text-[11px] font-medium text-sky-700 bg-sky-50 px-2 py-1 rounded border border-sky-200 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Đang đo đạc thực địa
                          </span>
                        )}
                        {task.status === 'INSPECTION_ASSIGNED' && (
                          <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Chờ tổ tiếp cận
                          </span>
                        )}
                      </div>
                    ) : (
                      /* Hành động dành cho Kỹ thuật viên hiện trường (STAFF) */
                      <>
                        {task.status === 'INSPECTION_ASSIGNED' && (
                          <button
                            onClick={() => handleStartInspection(task.id)}
                            className="px-3.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs"
                          >
                            <Compass className="w-3.5 h-3.5" />
                            <span>Bắt đầu khảo sát</span>
                          </button>
                        )}

                        {task.status === 'INSPECTING' && (
                          <button
                            onClick={() => handleOpenSurveyModal(task)}
                            className={`px-3.5 py-1.5 rounded-md text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs ${
                              task.inspection?.inspectionStatus === 'REVISE_REQUESTED' || task.rejectionReason
                                ? 'bg-amber-600 hover:bg-amber-700'
                                : 'bg-teal-600 hover:bg-teal-700'
                            }`}
                          >
                            <FileCheck className="w-3.5 h-3.5" />
                            <span>{task.inspection?.inspectionStatus === 'REVISE_REQUESTED' || task.rejectionReason ? 'Chỉnh sửa & Nộp lại' : 'Lập biên bản khảo sát'}</span>
                          </button>
                        )}

                        {task.status === 'INSPECTED' && (
                          <span className="text-[11px] font-medium text-teal-700 bg-teal-50 px-2.5 py-1 rounded border border-teal-200">
                            Đã gửi kết quả • Chờ duyệt
                          </span>
                        )}
                      </>
                    )}

                    {/* Chỉ đường GPS Google Maps & Xem chi tiết hồ sơ */}
                    {buildGoogleMapsDirectionsUrl(task.latitude, task.longitude) && (
                      <a
                        href={buildGoogleMapsDirectionsUrl(task.latitude, task.longitude)!}
                        target="_blank"
                        rel="noreferrer"
                        className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-teal-50 text-slate-500 hover:text-teal-700 transition-colors shrink-0 shadow-2xs"
                        title="Mở chỉ đường Google Maps tới điểm khảo sát"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <Link
                      to={`/incidents/${task.id}`}
                      className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-blue-600 transition-colors shrink-0 shadow-2xs"
                      title="Xem chi tiết hồ sơ sự cố"
                    >
                      <Eye className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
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

      {/* MODAL: BÁO CÁO KHẢO SÁT HIỆN TRƯỜNG */}
      {selectedSurveyTask && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white max-w-3xl w-full max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in my-6">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <Compass className="w-5 h-5 text-teal-600" />
                <span>Biên bản khảo sát hiện trường kỹ thuật</span>
                <span className="font-mono text-xs text-blue-700 font-medium px-2 py-0.5 bg-blue-50 rounded border border-blue-200">
                  {selectedSurveyTask.ticketCode?.startsWith('#') ? selectedSurveyTask.ticketCode : `#${selectedSurveyTask.ticketCode}`}
                </span>
              </div>
              <button
                onClick={() => setSelectedSurveyTask(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSurvey} className="p-6 flex flex-col gap-4 text-xs overflow-y-auto">
              {/* Tóm tắt hiện trạng người dân phản ánh & trạng thái biên bản */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-start gap-3">
                {selectedSurveyTask.imageUrl && (
                  <a
                    href={selectedSurveyTask.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-16 h-16 rounded-md overflow-hidden border border-slate-200 shrink-0 block hover:opacity-90"
                    title="Mở ảnh hiện trường người dân gửi"
                  >
                    <img
                      src={selectedSurveyTask.imageUrl}
                      alt="Ảnh phản ánh"
                      className="w-full h-full object-cover"
                    />
                  </a>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900 truncate" title={selectedSurveyTask.title}>
                    {selectedSurveyTask.title}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                    {selectedSurveyTask.address || `${selectedSurveyTask.latitude}, ${selectedSurveyTask.longitude}`}
                    {selectedSurveyTask.description ? ` — ${selectedSurveyTask.description}` : ''}
                  </div>
                  {selectedSurveyTask.inspection?.inspectionStatus === 'DRAFT' && (
                    <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-semibold">
                      Đang chỉnh sửa bản nháp (v{selectedSurveyTask.inspection.version || 1})
                    </span>
                  )}
                </div>
              </div>

              {selectedSurveyTask.inspection?.inspectionStatus === 'REVISE_REQUESTED' &&
                selectedSurveyTask.inspection?.revisionReason && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Quản trị viên yêu cầu khảo sát lại:</div>
                      <div className="mt-0.5 text-rose-800">{selectedSurveyTask.inspection.revisionReason}</div>
                    </div>
                  </div>
                )}

              {/* Xác thực tọa độ GPS & Chọn trên bản đồ */}
              <div className="p-3 bg-slate-50 rounded-md border border-slate-200 flex flex-col gap-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    Tọa độ GPS xác thực hiện trường:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowSurveyMapPicker((v) => !v)}
                      className={`px-2 py-0.5 rounded border flex items-center gap-1 font-medium transition-colors ${
                        showSurveyMapPicker
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                      }`}
                    >
                      <MapIcon className="w-3 h-3" />
                      {showSurveyMapPicker ? 'Ẩn bản đồ' : 'Chọn trên bản đồ'}
                    </button>
                    <button
                      type="button"
                      onClick={handleGetLiveLocation}
                      className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 flex items-center gap-1 font-medium transition-colors"
                    >
                      <Navigation className="w-3 h-3" />
                      Lấy vị trí GPS hiện tại
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">Vĩ độ (Latitude)</label>
                    <input
                      type="number"
                      step="any"
                      value={surveyLatitude}
                      onChange={(e) => setSurveyLatitude(parseFloat(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-slate-300 font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Kinh độ (Longitude)</label>
                    <input
                      type="number"
                      step="any"
                      value={surveyLongitude}
                      onChange={(e) => setSurveyLongitude(parseFloat(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-slate-300 font-mono text-slate-900"
                    />
                  </div>
                </div>
                {showSurveyMapPicker && (
                  <div className="pt-1">
                    <MapPicker
                      latitude={surveyLatitude}
                      longitude={surveyLongitude}
                      onLocationChange={(lat, lng) => {
                        setSurveyLatitude(Number(lat.toFixed(6)));
                        setSurveyLongitude(Number(lng.toFixed(6)));
                      }}
                      className="h-52 w-full"
                    />
                    <span className="text-[10px] text-slate-500 block mt-1">
                      Nhấn lên bản đồ hoặc kéo thả ghim để hiệu chỉnh vị trí khảo sát thực tế.
                    </span>
                  </div>
                )}
              </div>

              {/* Tùy chọn xác nhận không có hư hỏng tại hiện trường */}
              <label className="p-3 rounded-lg border border-amber-200 bg-amber-50/70 flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={noDamageFound}
                  onChange={(e) => setNoDamageFound(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <div>
                  <div className="font-semibold text-amber-950">
                    Không phát hiện hư hỏng tại hiện trường (Báo nhầm / Đã được dọn dẹp trước đó)
                  </div>
                  <div className="text-[11px] text-amber-800 mt-0.5">
                    Chọn mục này nếu thực địa thông thoáng không cần sửa chữa; vẫn yêu cầu ảnh chụp hiện trường xác minh.
                  </div>
                </div>
              </label>

              {noDamageFound ? (
                <div className="p-3.5 rounded-lg bg-amber-50/40 border border-amber-200 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-800">
                      Lý do xác nhận không có hư hỏng *
                    </label>
                    <span className={`text-[10px] font-mono ${reasonNoDamage.trim().length >= 10 ? 'text-emerald-600 font-semibold' : 'text-rose-500'}`}>
                      {reasonNoDamage.trim().length}/10 ký tự tối thiểu
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={reasonNoDamage}
                    onChange={(e) => setReasonNoDamage(e.target.value)}
                    placeholder="Ghi rõ tình trạng thực tế: ví dụ vật cản đã tự được thu dọn trước khi tới, hoặc phản ánh sai vị trí/báo nhầm..."
                    className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 font-medium text-slate-900"
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-medium mb-1 text-slate-700">1. Loại hư hỏng *</label>
                      <select
                        value={confirmedCategory}
                        onChange={(e) => handleCategoryChange(e.target.value as Category)}
                        className="w-full px-2.5 py-2 rounded-md bg-white border border-slate-300 font-medium text-slate-900 cursor-pointer"
                      >
                        <option value="POTHOLE">Ổ gà / Hố sụt lún</option>
                        <option value="ROAD_CRACK">Vết nứt mặt đường</option>
                        <option value="ROAD_OBSTACLE">Chướng ngại vật / Vật cản</option>
                        <option value="ROAD_FLOODING">Điểm ngập úng</option>
                        <option value="COMPLEX_DAMAGE">Hư hỏng phức hợp</option>
                        <option value="OTHER">Hư hỏng kết cấu khác</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium mb-1 text-slate-700">2. Mức độ hư hỏng *</label>
                      <select
                        value={actualSeverity}
                        onChange={(e) => setActualSeverity(e.target.value as Severity)}
                        className="w-full px-2.5 py-2 rounded-md bg-white border border-slate-300 font-medium text-slate-900 cursor-pointer"
                      >
                        <option value="CRITICAL">Khẩn cấp (Cực kỳ nặng)</option>
                        <option value="HIGH">Nghiêm trọng (Nặng)</option>
                        <option value="MEDIUM">Trung bình</option>
                        <option value="LOW">Mức độ nhẹ</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium mb-1 text-slate-700">3. Ảnh hưởng giao thông *</label>
                      <select
                        value={trafficImpact}
                        onChange={(e) => setTrafficImpact(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-md bg-white border border-slate-300 font-medium text-slate-900 cursor-pointer"
                      >
                        <option value="HIGH">Cao (Cản trở làn xe chính)</option>
                        <option value="CRITICAL">Rất nghiêm trọng (Gây tê liệt)</option>
                        <option value="MEDIUM">Trung bình (Xe di chuyển chậm)</option>
                        <option value="LOW">Thấp (Lưu thông bình thường)</option>
                      </select>
                    </div>
                  </div>

                  {/* Phân loại vật cản cụ thể khi là ROAD_OBSTACLE */}
                  {confirmedCategory === 'ROAD_OBSTACLE' && (
                    <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                          <span>🚧</span> Phân loại vật cản cụ thể ngoài hiện trường:
                        </span>
                        <span className="text-[11px] text-amber-700">Khớp với loại vật cản AI nhận diện</span>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {[
                          { id: 'TREE', label: '🌲 Cây ngã / cành đổ', sub: 'Thân cành chắn đường', solutionIdx: 0, l: 4.5, w: 2.5, d: 40 },
                          { id: 'TIRE', label: '🛞 Lốp xe nổ / vỏ rơi', sub: 'Vỏ lốp rơi cao tốc/đường', solutionIdx: 1, l: 1.5, w: 1.0, d: 30 },
                          { id: 'DEBRIS', label: '📦 Thùng xốp / sọt nhựa', sub: 'Bàn ghế / vật lấn chiếm', solutionIdx: 2, l: 2.5, w: 1.5, d: 40 },
                          { id: 'BARRIER', label: '🚧 Cọc tiêu / rào chắn / đá', sub: 'Rào ngã, đá sạt trượt', solutionIdx: 3, l: 3.5, w: 2.0, d: 35 },
                        ].map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setObstacleSubType(item.id as ObstacleSubType);
                              setProposedSolution(SOLUTION_PRESETS.ROAD_OBSTACLE[item.solutionIdx]);
                              setEstimatedLengthM(item.l);
                              setEstimatedWidthM(item.w);
                              setEstimatedDepthCm(item.d);
                            }}
                            className={`p-2.5 rounded-lg text-xs border text-left transition-all cursor-pointer ${
                              obstacleSubType === item.id
                                ? 'bg-amber-600 text-white border-amber-600 shadow-sm font-semibold'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300 hover:bg-amber-50/70'
                            }`}
                          >
                            <div className="font-semibold leading-tight">{item.label}</div>
                            <div className={`text-[10px] mt-0.5 ${obstacleSubType === item.id ? 'text-amber-100' : 'text-slate-500'}`}>
                              {item.sub}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                      <span className="font-semibold text-slate-800">{dimLabels.title}</span>
                      {(confirmedCategory === 'POTHOLE' || confirmedCategory === 'COMPLEX_DAMAGE' || confirmedCategory === 'OTHER') && (
                        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => setRepairMode('CARBONCOR')}
                            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                              repairMode === 'CARBONCOR'
                                ? 'bg-teal-600 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Vá nguội Carboncor
                          </button>
                          <button
                            type="button"
                            onClick={() => setRepairMode('HOT_BTN')}
                            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                              repairMode === 'HOT_BTN'
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Thảm BTN nóng C12.5
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-600 font-medium">{dimLabels.lLabel}</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={estimatedLengthM}
                          onChange={(e) => setEstimatedLengthM(parseFloat(e.target.value) || 0)}
                          className="w-full px-2 py-1.5 rounded bg-white border border-slate-300 font-medium text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-600 font-medium">{dimLabels.wLabel}</label>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          value={estimatedWidthM}
                          onChange={(e) => setEstimatedWidthM(parseFloat(e.target.value) || 0)}
                          className="w-full px-2 py-1.5 rounded bg-white border border-slate-300 font-medium text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-600 font-medium">{dimLabels.dLabel}</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={estimatedDepthCm}
                          onChange={(e) => setEstimatedDepthCm(parseFloat(e.target.value) || 0)}
                          className="w-full px-2 py-1.5 rounded bg-white border border-slate-300 font-medium text-slate-900"
                        />
                      </div>
                    </div>

                    {/* Tự động tính toán diện tích, khối lượng & định mức vật tư (BoQ) */}
                    {estimatedLengthM > 0 && estimatedWidthM > 0 && (
                      <div className="mt-3 p-2.5 bg-blue-50/80 rounded-md border border-blue-200 text-xs flex flex-col gap-2">
                        <div className="flex items-center gap-1.5 font-semibold text-blue-900">
                          <Calculator className="w-3.5 h-3.5 text-blue-600" />
                          <span>Dự toán diện tích, khối lượng & định mức vật tư:</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center">
                          <div className="bg-white p-2.5 rounded-lg border border-blue-100 shadow-2xs">
                            <span className="text-[11px] text-slate-600 block leading-tight font-medium mb-1">{liveBoq.card1Title}</span>
                            <span className="text-sm font-bold text-blue-700 font-mono">{liveBoq.card1Value}</span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">{liveBoq.card1Sub}</span>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-blue-100 shadow-2xs">
                            <span className="text-[11px] text-slate-600 block leading-tight font-medium mb-1">{liveBoq.card2Title}</span>
                            <span className="text-sm font-bold text-indigo-700 font-mono">{liveBoq.card2Value}</span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">{liveBoq.card2Sub}</span>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-blue-100 shadow-2xs">
                            <span className="text-[11px] text-slate-600 block leading-tight font-medium mb-1">{liveBoq.card3Title}</span>
                            <span className="text-sm font-bold text-emerald-700 font-mono">{liveBoq.card3Value}</span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">{liveBoq.card3Sub}</span>
                          </div>
                        </div>

                        {(() => {
                          const activeMaterials = customMaterials ?? liveBoq.materials;
                          const isCustomMode = customMaterials !== null;
                          if (activeMaterials.length === 0 && !isEditingMaterials) return null;

                          return (
                            <div className="bg-white/95 rounded-md border border-blue-100 p-2.5 flex flex-col gap-2">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700">
                                  <Package className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Vật tư & thiết bị dự toán kèm theo:</span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded border text-[9px] font-semibold ${
                                      isCustomMode
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-blue-50 text-blue-700 border-blue-200'
                                    }`}
                                  >
                                    {isCustomMode ? 'Đã chỉnh sửa thực tế' : 'Gợi ý mặc định'}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {isCustomMode && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCustomMaterials(null);
                                        setIsEditingMaterials(false);
                                      }}
                                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[10px] font-medium flex items-center gap-1 transition-colors"
                                      title="Bỏ chỉnh sửa và quay lại tính tự động theo kích thước"
                                    >
                                      <RotateCcw className="w-2.5 h-2.5" />
                                      Khôi phục gợi ý mặc định
                                    </button>
                                  )}
                                  {!isEditingMaterials ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (customMaterials === null) {
                                          setCustomMaterials(liveBoq.materials.map((m) => ({ ...m })));
                                        }
                                        setIsEditingMaterials(true);
                                      }}
                                      className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-semibold flex items-center gap-1 transition-colors"
                                    >
                                      <Pencil className="w-2.5 h-2.5" />
                                      Chỉnh sửa / Ghi đè
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setIsEditingMaterials(false)}
                                      className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold flex items-center gap-1 transition-colors"
                                    >
                                      <Check className="w-2.5 h-2.5" />
                                      Xong
                                    </button>
                                  )}
                                </div>
                              </div>

                              {isEditingMaterials ? (
                                <div className="flex flex-col gap-1.5">
                                  {(customMaterials || []).map((m, idx) => (
                                    <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-slate-50 p-1.5 rounded border border-slate-200">
                                      <input
                                        type="text"
                                        value={m.label}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setCustomMaterials((prev) =>
                                            (prev || []).map((item, i) => (i === idx ? { ...item, label: val } : item))
                                          );
                                        }}
                                        placeholder="Tên vật tư / thiết bị..."
                                        className="col-span-6 px-2 py-1 rounded bg-white border border-slate-300 text-[11px] text-slate-900"
                                      />
                                      <input
                                        type="text"
                                        value={m.value}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setCustomMaterials((prev) =>
                                            (prev || []).map((item, i) => (i === idx ? { ...item, value: val } : item))
                                          );
                                        }}
                                        placeholder="Số lượng (vd: 8 bao)"
                                        className="col-span-3 px-2 py-1 rounded bg-white border border-slate-300 font-mono text-[11px] text-slate-900"
                                      />
                                      <input
                                        type="text"
                                        value={m.note || ''}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setCustomMaterials((prev) =>
                                            (prev || []).map((item, i) => (i === idx ? { ...item, note: val } : item))
                                          );
                                        }}
                                        placeholder="Ghi chú"
                                        className="col-span-2 px-2 py-1 rounded bg-white border border-slate-300 text-[11px] text-slate-700"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCustomMaterials((prev) => (prev || []).filter((_, i) => i !== idx))
                                        }
                                        className="col-span-1 flex items-center justify-center p-1 rounded text-rose-600 hover:bg-rose-50 transition-colors"
                                        title="Xóa dòng vật tư này"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCustomMaterials((prev) => [
                                        ...(prev || []),
                                        { label: '', value: '', note: '' },
                                      ])
                                    }
                                    className="self-start px-2.5 py-1 rounded bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                                  >
                                    <Plus className="w-3 h-3" />
                                    Thêm vật tư / thiết bị phát sinh
                                  </button>
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                                  {activeMaterials.map((m, idx) => (
                                    <div key={idx} className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-50 border border-slate-200/70 text-[11px]">
                                      <span className="text-slate-600 truncate" title={m.note ? `${m.label} — ${m.note}` : m.label}>
                                        {m.label}
                                      </span>
                                      <span className="font-mono font-semibold text-slate-900 shrink-0">{m.value}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        <span className="text-[10px] text-slate-500 italic block text-center">
                          {liveBoq.formulaNote}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-medium text-slate-700">Đề xuất phương án xử lý kỹ thuật *</label>
                      <span className={`text-[10px] font-mono ${proposedSolution.trim().length >= 10 ? 'text-emerald-600 font-semibold' : 'text-rose-500'}`}>
                        {proposedSolution.trim().length}/10 ký tự tối thiểu
                      </span>
                    </div>

                    {/* Gợi ý phương án nhanh 1-Click theo từng loại hư hỏng */}
                    <div className="flex flex-col gap-1.5 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                          💡 Gợi ý giải pháp mẫu (Click để chọn):
                        </span>
                      </div>
                      <div className="flex flex-col gap-1">
                        {(SOLUTION_PRESETS[confirmedCategory] || SOLUTION_PRESETS.POTHOLE).map((preset, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setProposedSolution(preset)}
                            className={`text-[11px] px-3 py-1.5 rounded-lg border transition-all text-left cursor-pointer leading-relaxed ${
                              proposedSolution === preset
                                ? 'bg-sky-50 text-sky-800 border-sky-400 font-semibold shadow-2xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                            }`}
                            title="Nhấn để áp dụng giải pháp này"
                          >
                            • {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={proposedSolution}
                      onChange={(e) => setProposedSolution(e.target.value)}
                      placeholder="Ghi rõ giải pháp kỹ thuật cụ thể..."
                      className={`w-full px-3 py-2 rounded-md bg-white border font-medium text-slate-900 ${
                        proposedSolution.trim().length > 0 && proposedSolution.trim().length < 10
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>
                </>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-medium text-slate-700">
                    Ảnh chụp hiện trạng tại hiện trường * <span className="text-teal-600 font-semibold">(Cần có khi gửi chính thức; lưu nháp có thể bổ sung sau)</span>
                  </label>
                  <span className={`text-[10px] font-semibold ${retainedInspectionPhotos.length + surveyPhotos.length > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {retainedInspectionPhotos.length > 0
                      ? `Giữ ${retainedInspectionPhotos.length} ảnh đã lưu + ${surveyPhotos.length} ảnh mới`
                      : surveyPhotos.length > 0
                        ? `Đã chọn ${surveyPhotos.length} ảnh`
                        : 'Chưa có ảnh'}
                  </span>
                </div>

                {/* Hiển thị ảnh đã lưu từ bản nháp / lần khảo sát trước (cho phép xóa bớt nếu chụp nhầm) */}
                {retainedInspectionPhotos.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-2">
                    {retainedInspectionPhotos.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative w-16 h-16 rounded-md overflow-hidden border border-teal-300 shadow-2xs"
                        title="Ảnh đã lưu trên máy chủ"
                      >
                        <a href={url} target="_blank" rel="noreferrer" className="block w-full h-full">
                          <img src={url} alt={`Ảnh đã lưu ${idx + 1}`} className="w-full h-full object-cover" />
                        </a>
                        <span className="pointer-events-none absolute bottom-0 inset-x-0 bg-teal-900/75 text-white text-[9px] text-center py-0.5">
                          Đã lưu
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRetainedInspectionPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-0.5 right-0.5 w-4.5 h-4.5 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-rose-600 transition-colors"
                          title="Xóa ảnh đã lưu này khỏi biên bản"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      const incoming = Array.from(e.target.files);
                      setSurveyPhotos((prev) => [...prev, ...incoming]);
                      e.target.value = '';
                    }
                  }}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                />
                {surveyPhotos.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {surveyPhotos.map((file, idx) => (
                      <div key={`${file.name}-${idx}`} className="relative group w-20 h-20 rounded-md overflow-hidden border border-teal-200 bg-slate-100 shadow-2xs">
                        {surveyPhotoPreviews[idx] && (
                          <img
                            src={surveyPhotoPreviews[idx]}
                            alt={file.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => setSurveyPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-rose-600 transition-colors"
                          title={`Xóa ảnh ${file.name}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">Nhận xét & Ghi chú thêm (Tùy chọn)</label>
                <textarea
                  rows={2}
                  value={surveyNotes}
                  onChange={(e) => setSurveyNotes(e.target.value)}
                  placeholder="Ghi chú thêm về thời tiết, mật độ phương tiện qua lại, chướng ngại vật phụ cận..."
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 font-medium text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedSurveyTask(null)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isSubmittingSurvey}
                  onClick={() => handleSubmitSurvey(undefined, 'DRAFT')}
                  className="px-3.5 py-1.5 rounded-md border border-teal-300 bg-teal-50 text-teal-800 font-medium hover:bg-teal-100 transition-colors disabled:opacity-50"
                  title="Lưu tạm thời để tiếp tục bổ sung số liệu sau"
                >
                  Lưu nháp
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSurvey}
                  className="px-4 py-1.5 rounded-md bg-teal-600 text-white font-medium hover:bg-teal-700 transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isSubmittingSurvey
                      ? 'Đang gửi...'
                      : noDamageFound
                        ? 'Xác nhận không có hư hỏng'
                        : 'Nộp biên bản chính thức'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thẩm định & Duyệt phương án Khảo sát (Dành cho Admin) */}
      {reviewTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-hidden border border-slate-200 flex flex-col">
            {/* Header Modal */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
                  <Compass className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-base text-slate-900">
                      Biên bản Khảo sát Hiện trường
                    </h3>
                    <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/80">
                      {reviewTask.ticketCode?.startsWith('#') ? reviewTask.ticketCode : `#${reviewTask.ticketCode}`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thông tin đo đạc thực tế, vật tư dự kiến và phương án sửa chữa
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReviewTask(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex flex-col gap-5 text-xs text-slate-700">
              {/* 1. THÔNG TIN HÀNH CHÍNH & PHÁP LÝ KHẢO SÁT */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-4 bg-slate-50/90 rounded-xl border border-slate-200/80">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-100/80 text-blue-700 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 block">Đơn vị khảo sát:</span>
                    <span className="font-semibold text-slate-900 text-xs block truncate mt-0.5" title={reviewTask.inspectionTeamName || reviewTask.inspection?.inspectionTeamName}>
                      {reviewTask.inspectionTeamName || reviewTask.inspection?.inspectionTeamName || 'Tổ Khảo Sát Hiện Trường'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-100/80 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 block">Người khảo sát:</span>
                    <span className="font-semibold text-slate-900 text-xs block truncate mt-0.5" title={reviewTask.inspection?.inspectorName || reviewTask.assignment?.assignedToStaffName}>
                      {reviewTask.inspection?.inspectorName || reviewTask.assignment?.assignedToStaffName || 'Người khảo sát'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 block">Thời gian nộp biên bản:</span>
                    <span className="font-mono text-slate-800 text-xs font-semibold block mt-0.5">
                      {reviewTask.inspection?.inspectedAt ? new Date(reviewTask.inspection.inspectedAt).toLocaleString('vi-VN') : 'Vừa xong'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-rose-100/80 text-rose-700 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 block">Tọa độ GPS thực tế:</span>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="font-mono text-slate-800 text-xs font-semibold">
                        {reviewTask.inspection?.actualLatitude ? `${Number(reviewTask.inspection.actualLatitude).toFixed(4)}, ${Number(reviewTask.inspection.actualLongitude).toFixed(4)}` : `${Number(reviewTask.latitude).toFixed(4)}, ${Number(reviewTask.longitude).toFixed(4)}`}
                      </span>
                      <span className="text-[10px] text-teal-700 font-semibold bg-teal-50 px-1.5 py-0.2 rounded border border-teal-200">
                        ±{reviewTask.inspection?.gpsAccuracy || 3.5}m
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. SỐ ĐO & BÓC TÁCH KHỐI LƯỢNG VẬT TƯ (BoQ) */}
              {(() => {
                if (reviewTask.inspection?.noDamageFound) {
                  return (
                    <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 font-bold text-emerald-950 text-xs sm:text-sm">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Kết luận thực địa: Không phát hiện hư hỏng tại hiện trường</span>
                      </div>
                      <p className="text-xs text-emerald-800">
                        {reviewTask.inspection.reasonNoDamage || 'Hiện trường thông thoáng hoặc đã được khắc phục trước đó.'}
                      </p>
                    </div>
                  );
                }

                const confirmedCat = reviewTask.inspection?.confirmedCategory || reviewTask.category;
                const actualSev = reviewTask.inspection?.actualSeverity || reviewTask.severity;
                const catMeta = getCategoryMeta(confirmedCat);
                const sevMeta = getSeverityDisplay(actualSev);
                const boq = calculateBoQ({
                  category: confirmedCat,
                  sizeStr: reviewTask.inspection?.estimatedSize,
                });

                return (
                  <div className="bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-slate-50/60 rounded-xl border border-blue-200/80 p-4 shadow-2xs flex flex-col gap-3.5">
                    {/* Header Khối BoQ: Phân loại & Mức độ nổi bật */}
                    <div className="flex items-center justify-between flex-wrap gap-2.5 pb-2.5 border-b border-blue-100/80">
                      <div className="flex items-center gap-2 font-bold text-slate-900 text-xs sm:text-sm">
                        <div className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center">
                          <Calculator className="w-3.5 h-3.5" />
                        </div>
                        <span>Số đo & Khối lượng vật tư dự toán</span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Tag Phân loại xác nhận */}
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border shadow-2xs ${catMeta.bg} ${catMeta.text} ${catMeta.border}`}>
                          <Layers className="w-3.5 h-3.5 shrink-0" />
                          <span>Loại sự cố: {catMeta.label}</span>
                        </span>

                        {/* Tag Mức độ hư hại thực tế */}
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border shadow-2xs ${sevMeta.bg} ${sevMeta.text} ${sevMeta.border}`}>
                          <span className={`w-2 h-2 rounded-full ${sevMeta.dot}`} />
                          <span>Mức độ hư hại: {sevMeta.label}</span>
                        </span>

                        {/* Tag Ảnh hưởng giao thông */}
                        {(() => {
                          const impact = formatTrafficImpact(reviewTask.inspection?.trafficImpact);
                          if (!impact) return null;
                          return (
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border shadow-2xs ${impact.color}`}>
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>{impact.label}</span>
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    {/* 3 Thẻ Chỉ số Đo đạc (Metrics Grid) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                      {/* Thẻ 1 */}
                      <div className="bg-white p-3 rounded-lg border border-blue-100 shadow-2xs flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 font-medium mb-1">
                            <Ruler className="w-3.5 h-3.5 text-blue-600" />
                            <span>{boq.card1Title}</span>
                          </div>
                          <div className="font-mono text-base font-bold text-slate-900">
                            {boq.card1Value}
                          </div>
                        </div>
                        <div className="text-[10px] text-blue-700 font-medium bg-blue-50/70 px-1.5 py-0.5 rounded border border-blue-100/60 mt-1.5">
                          {boq.dimensionLabel} · {boq.depthLabel}
                        </div>
                      </div>

                      {/* Thẻ 2 */}
                      <div className="bg-white p-3 rounded-lg border border-blue-100 shadow-2xs flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 font-medium mb-1">
                            <FileText className="w-3.5 h-3.5 text-indigo-600" />
                            <span>{boq.card2Title}</span>
                          </div>
                          <div className="font-mono text-base font-bold text-indigo-700">
                            {boq.card2Value}
                          </div>
                        </div>
                        <div className="text-[10px] text-slate-500 font-medium mt-1.5">
                          {boq.card2Sub}
                        </div>
                      </div>

                      {/* Thẻ 3 */}
                      <div className="bg-white p-3 rounded-lg border border-blue-100 shadow-2xs flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 font-medium mb-1">
                            <Wrench className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{boq.card3Title}</span>
                          </div>
                          <div className="font-mono text-base font-bold text-emerald-700">
                            {boq.card3Value}
                          </div>
                        </div>
                        <div className="text-[10px] text-emerald-800 font-medium bg-emerald-50/70 px-1.5 py-0.5 rounded border border-emerald-100/60 mt-1.5 truncate" title={boq.card3Sub}>
                          {boq.card3Sub}
                        </div>
                      </div>
                    </div>

                    {/* Định mức vật tư & thiết bị đi kèm */}
                    {(() => {
                      const resolvedMaterials = resolveBoQMaterials(boq, reviewTask.inspection?.boqMaterialsJson);
                      if (resolvedMaterials.items.length === 0) return null;
                      return (
                        <div className="bg-white/90 px-3 py-2 rounded-lg border border-blue-100/80 flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                              <Package className="w-3.5 h-3.5 text-blue-600" />
                              <span>Định mức vật tư & thiết bị kèm theo:</span>
                            </div>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                                resolvedMaterials.isCustom
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              {resolvedMaterials.isCustom ? 'Đã điều chỉnh thực địa' : 'Gợi ý mặc định'}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {resolvedMaterials.items.map((m, idx) => (
                              <div key={idx} className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-50 border border-slate-200/70 text-[11px]">
                                <span className="text-slate-600 truncate" title={m.note ? `${m.label} — ${m.note}` : m.label}>
                                  {m.label}
                                </span>
                                <span className="font-mono font-semibold text-slate-900 shrink-0">{m.value}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Dòng quy cách nguyên văn */}
                    {reviewTask.inspection?.estimatedSize && (
                      <div className="bg-white/80 px-3 py-1.5 rounded-lg border border-blue-100/60 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-500 font-medium shrink-0">Thông số đo:</span>
                        <span className="font-mono font-medium text-slate-800 truncate" title={reviewTask.inspection.estimatedSize}>
                          {reviewTask.inspection.estimatedSize}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 3. PHƯƠNG ÁN KỸ THUẬT & LƯU Ý AN TOÀN HIỆN TRƯỜNG */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Phương án kỹ thuật đề xuất */}
                <div className="p-4 bg-sky-50/70 rounded-xl border border-sky-200 flex flex-col justify-between gap-2 shadow-2xs">
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-sky-950 text-xs mb-1.5">
                      <div className="w-5 h-5 rounded-md bg-sky-600 text-white flex items-center justify-center shrink-0">
                        <HardHat className="w-3 h-3" />
                      </div>
                      <span>Phương án kỹ thuật đề xuất từ Tổ khảo sát:</span>
                    </div>
                    <p className="text-slate-800 font-medium leading-relaxed bg-white/70 p-2.5 rounded-lg border border-sky-100">
                      "{reviewTask.inspection?.proposedSolution || 'Cào bóc lớp hư hỏng, tưới dính bám và thảm bù bê tông nhựa hoàn trả mặt đường.'}"
                    </p>
                  </div>
                </div>

                {/* Ghi chú an toàn hiện trường */}
                <div className="p-4 bg-amber-50/70 rounded-xl border border-amber-200 flex flex-col justify-between gap-2 shadow-2xs">
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-amber-950 text-xs mb-1.5">
                      <div className="w-5 h-5 rounded-md bg-amber-600 text-white flex items-center justify-center shrink-0">
                        <ShieldAlert className="w-3 h-3" />
                      </div>
                      <span>Lưu ý an toàn & Hiện trạng thực tế:</span>
                    </div>
                    <p className="text-slate-800 leading-relaxed bg-white/70 p-2.5 rounded-lg border border-amber-100">
                      {reviewTask.inspection?.notes || 'Đã kiểm tra hiện trường, các phương tiện lưu thông cần chú ý giảm tốc độ và quan sát chỉ dẫn.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* 4. THƯ VIỆN ẢNH CHỤP ĐO ĐẠC HIỆN TRƯỜNG */}
              {reviewTask.inspection?.inspectionPhotos && reviewTask.inspection.inspectionPhotos.length > 0 && (
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-blue-600" />
                      <span>Ảnh chụp đo đạc hiện trường ({reviewTask.inspection.inspectionPhotos.length} ảnh):</span>
                    </span>
                    <span className="text-[10px] text-slate-500">Nhấp vào ảnh để xem kích thước lớn</span>
                  </div>
                  <div className="flex gap-3 overflow-x-auto pb-1 pt-0.5">
                    {reviewTask.inspection.inspectionPhotos.map((photo, idx) => (
                      <a
                        key={idx}
                        href={photo}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative shrink-0 rounded-xl overflow-hidden border border-slate-200 shadow-2xs hover:shadow-md hover:border-blue-400 transition-all"
                      >
                        <img
                          src={photo}
                          alt={`Ảnh khảo sát ${idx + 1}`}
                          className="w-28 h-28 object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        <div className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <ExternalLink className="w-4 h-4" />
                        </div>
                        <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] px-1.5 py-0.2 rounded font-mono">
                          Ảnh {idx + 1}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Modal: Hành động & Điều hướng */}
            <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between flex-wrap gap-2.5 shrink-0">
              <Link
                to={`/incidents/${reviewTask.id}`}
                className="inline-flex items-center gap-1.5 text-blue-700 hover:text-blue-800 font-semibold text-xs hover:underline"
              >
                <Eye className="w-4 h-4" />
                <span>Xem toàn bộ hồ sơ sự cố chi tiết</span>
              </Link>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => handlePrintSurveyReport(reviewTask)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer transition-colors shadow-2xs"
                  title="In hoặc lưu PDF biên bản khảo sát"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>In biên bản</span>
                </button>
                {isTransferredToConstruction(reviewTask) ? (
                  <span className="flex items-center gap-1.5 text-emerald-800 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200 text-xs font-semibold shadow-2xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Đã bàn giao thi công</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-blue-800 bg-blue-50 px-3 py-1 rounded-lg border border-blue-200 text-xs font-semibold shadow-2xs">
                    <FileCheck className="w-3.5 h-3.5 text-blue-600" />
                    <span>Biên bản đã hoàn tất</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setReviewTask(null)}
                  className="px-4 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer transition-colors shadow-2xs"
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
