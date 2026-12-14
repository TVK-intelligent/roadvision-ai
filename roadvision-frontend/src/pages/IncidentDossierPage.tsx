import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { incidentApi } from '../services/incidentApi';
import { getApiErrorMessage } from '../services/axiosClient';
import { routingService, RouteResult } from '../services/routingService';
import { Incident, Team, Priority } from '../types';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from '../components/AuthModal';
import { openOfficialDossierPrintWindow } from '../utils/printDossier';
import { Timeline } from '../components/Timeline';
import { StatusBadge } from '../components/StatusBadge';
import { ImageCanvasWithBBox } from '../components/ImageCanvasWithBBox';
import { LeafletMap } from '../components/LeafletMap';
import { BeforeAfterSlider } from '../components/BeforeAfterSlider';
import { useToast } from '../components/Toast';
import { ConfirmSkipStepModal, SkipStepWarningKind } from '../components/ConfirmSkipStepModal';
import { ArrowLeft, CheckCircle2, Star, Hammer, ThumbsUp, AlertCircle, ShieldCheck, Eye, EyeOff, RotateCcw, AlertTriangle, ShieldAlert, Info, Clock, Compass, HardHat, Camera, FileCheck, X, Send, Ruler, Calendar, MapPin, Calculator, Globe, Navigation, Car, ChevronDown, Zap, Package, Printer } from 'lucide-react';
import { calculateBoQ, resolveBoQMaterials, parseMaterialsJson } from '../utils/boqCalculator';

export const IncidentDossierPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  const [incident, setIncident] = useState<Incident | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofNotes, setProofNotes] = useState<string>('');
  const [rating, setRating] = useState<number>(5);
  const [feedbackComments, setFeedbackComments] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [isUpvoting, setIsUpvoting] = useState<boolean>(false);
  const [previewInspectionPhoto, setPreviewInspectionPhoto] = useState<string | null>(null);

  // Trạng thái Khiếu nại (Citizen) & Lệnh thi công lại (Admin)
  const [adminDecision, setAdminDecision] = useState<'APPROVE' | 'REWORK'>('APPROVE');
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [isSubmittingDispute, setIsSubmittingDispute] = useState<boolean>(false);
  const [reworkInstructions, setReworkInstructions] = useState<string>('');
  const [isSubmittingRework, setIsSubmittingRework] = useState<boolean>(false);
  const [showDefectBoxes, setShowDefectBoxes] = useState<boolean>(false);

  // Modals Điều phối & Từ chối dành cho Admin (Bỏ bước xác nhận trung gian)
  const [teams, setTeams] = useState<Team[]>([]);
  const [isAssignInspectionOpen, setIsAssignInspectionOpen] = useState<boolean>(false);
  const [isAssignConstructionOpen, setIsAssignConstructionOpen] = useState<boolean>(false);
  const [isRejectOpen, setIsRejectOpen] = useState<boolean>(false);
  const [isDispatchMenuOpen, setIsDispatchMenuOpen] = useState<boolean>(false);
  const [skipStepKind, setSkipStepKind] = useState<SkipStepWarningKind | null>(null);
  const [isSubmittingDispatch, setIsSubmittingDispatch] = useState<boolean>(false);
  const [routeDetails, setRouteDetails] = useState<Record<number, RouteResult>>({});
  const [showRouteMap, setShowRouteMap] = useState<boolean>(false);

  // Form giao khảo sát
  const [inspectionTeamId, setInspectionTeamId] = useState<number>(1);
  const [inspectionPriority, setInspectionPriority] = useState<Priority>('NORMAL');
  const [inspectionNotes, setInspectionNotes] = useState<string>('Khẩn trương đến hiện trường kiểm tra độ sụt lún và đo đạc kích thước thực tế.');

  // Form giao thi công
  const [constructionTeamId, setConstructionTeamId] = useState<number>(2);
  const [constructionPriority, setConstructionPriority] = useState<Priority>('HIGH');
  const [workPlan, setWorkPlan] = useState<string>('Tiến hành cào bóc, tưới nhựa dính bám và thảm bù BTN hoàn trả mặt đường an toàn.');
  const [plannedDeadline, setPlannedDeadline] = useState<string>('');
  const [isRejectInspectionOpen, setIsRejectInspectionOpen] = useState<boolean>(false);
  const [inspectionRevisionReason, setInspectionRevisionReason] = useState<string>('');
  const [isDelayModalOpen, setIsDelayModalOpen] = useState<boolean>(false);
  const [delayReasonInput, setDelayReasonInput] = useState<string>('');
  const [safetyNotes, setSafetyNotes] = useState<string>('Bố trí cọc tiêu, biển báo công trường và đèn chớp cảnh báo phương tiện.');
  const [fastTrackReason, setFastTrackReason] = useState<string>('');

  // Xem lộ trình OSRM trên bản đồ mini trong Modal
  const [showRouteMapInspection, setShowRouteMapInspection] = useState<boolean>(false);
  const [showRouteMapConstruction, setShowRouteMapConstruction] = useState<boolean>(false);

  // Form từ chối
  const [rejectionReason, setRejectionReason] = useState<string>('');

  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: number;
      action: string;
      fromStatus?: string | null;
      toStatus?: string | null;
      actorName?: string | null;
      notes?: string | null;
      createdAt: string;
    }>
  >([]);

  const fetchDossier = () => {
    if (!id) return;
    setLoading(true);
    const trimmedId = id.trim();
    const request =
      isAuthenticated && /^\d+$/.test(trimmedId)
        ? incidentApi.getIncidentById(trimmedId)
        : incidentApi.lookupIncident(trimmedId);

    request
      .then((res) => {
        setIncident(res.data);
        if (isAuthenticated && res.data?.id) {
          incidentApi
            .getAuditLogs(res.data.id)
            .then((logRes) => setAuditLogs(logRes.data || []))
            .catch(() => setAuditLogs([]));
        } else {
          setAuditLogs([]);
        }
      })
      .catch(() => {
        setIncident(null);
        setAuditLogs([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDossier();
  }, [id, isAuthenticated]);

  // Xác định xem quy trình có bỏ qua bước khảo sát thực địa hay không (Fast-Track)
  const isInspectionSkipped = useMemo(() => {
    if (!incident) return false;
    const hasCompletedInspection = Boolean(incident.inspection && incident.inspection.confirmedCategory);
    const isInInspectionPhase = ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED'].includes(incident.status);
    const hasMovedToConstruction = Boolean(incident.assignedTeamName) || ['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION', 'RESOLVED', 'CLOSED'].includes(incident.status);
    return !hasCompletedInspection && !isInInspectionPhase && hasMovedToConstruction;
  }, [incident]);

  const handleUpvote = async () => {
    if (!incident) return;
    if (!isAuthenticated || !user) {
      setIsAuthModalOpen(true);
      toast.warning('Bạn hãy đăng nhập bằng tài khoản người dân để đồng tình với sự cố này nhé.');
      return;
    }
    setIsUpvoting(true);
    try {
      const res = await incidentApi.upvoteIncident(incident.id);
      setIncident(res.data);
      toast.success('Đã ghi nhận ý kiến đồng tình của bạn!');
    } catch (e: any) {
      toast.info(getApiErrorMessage(e, 'Bạn đã đồng tình với phản ánh này rồi.'));
    } finally {
      setIsUpvoting(false);
    }
  };

  // Staff chuyển sang IN_PROGRESS
  const handleStartRepair = async () => {
    if (!incident) return;
    try {
      await incidentApi.updateStatus(incident.id, 'IN_PROGRESS');
      setIncident({ ...incident, status: 'IN_PROGRESS' });
      toast.info('Đã chuyển trạng thái sang Đang thi công!', 'Bắt đầu xử lý');
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, 'Lỗi khi cập nhật trạng thái'), 'Thông báo');
    }
  };

  // Staff nộp ảnh nghiệm thu (Proof of Work)
  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident || !proofFile) {
      toast.warning('Bạn hãy chọn ảnh chụp hiện trường sau khi hoàn thành nhé.');
      return;
    }

    const formData = new FormData();
    formData.append('proofImage', proofFile);
    formData.append('notes', proofNotes);

    try {
      const res = await incidentApi.submitAcceptance(incident.id, formData);
      const updated = res.data;
      if (updated.resolution?.aiVerificationStatus === 'AI_VERIFIED_CLEAN') {
        toast.success('Kiểm tra đạt yêu cầu: Mặt đường đã được sửa phẳng phiu!', 'Đạt yêu cầu');
      } else if (updated.resolution?.aiVerificationStatus === 'AI_WARNING_DEFECT_REMAINS') {
        toast.warning(updated.resolution.aiVerificationNotes || 'Lưu ý: Vẫn còn dấu hiệu hư hỏng trên ảnh chụp.', 'Cần kiểm tra thêm');
      } else {
        toast.success('Đã gửi ảnh hoàn thành công việc!', 'Đã gửi');
      }
      setIncident(updated);
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, 'Lỗi khi nộp ảnh nghiệm thu'), 'Thông báo');
    }
  };

  // Citizen / Admin đóng phiếu (RESOLVED -> CLOSED) hoặc Admin duyệt nghiệm thu 7 giai đoạn (PENDING_ACCEPTANCE -> CLOSED)
  const handleCloseSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!incident) return;

    try {
      if (user?.role === 'ROLE_ADMIN' && incident.status === 'PENDING_ACCEPTANCE') {
        const res = await incidentApi.reviewAcceptance(incident.id, {
          approved: true,
          notes: feedbackComments.trim() || 'Kiểm tra đạt yêu cầu và bảo đảm an toàn giao thông.',
        });
        toast.success('Đã xác nhận hoàn thành! Hồ sơ sự cố đã được đóng.', 'Hoàn tất');
        setIncident(res.data);
        return;
      }

      const res = await incidentApi.closeIncident(incident.id, feedbackComments ? { rating, comments: feedbackComments } : undefined);
      toast.success('Hồ sơ sự cố đã được đóng và lưu lại.', 'Hoàn tất');
      setIncident(res.data);
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, 'Lỗi khi đóng sự cố'), 'Thông báo');
    }
  };

  // Citizen gửi đánh giá độc lập sau khi sự cố hoàn thành/đóng
  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;

    try {
      const res = await incidentApi.submitFeedback(incident.id, { rating, comments: feedbackComments });
      toast.success('Cảm ơn bạn đã gửi đánh giá!', 'Đánh giá thành công');
      setIncident(res.data);
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, 'Lỗi khi gửi đánh giá'), 'Thông báo');
    }
  };

  // Citizen gửi khiếu nại (Dispute)
  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    if (!disputeReason.trim()) {
      toast.warning('Bạn hãy nhập lý do chưa hài lòng để chúng tôi kiểm tra lại nhé.');
      return;
    }

    setIsSubmittingDispute(true);
    try {
      const res = await incidentApi.disputeIncident(incident.id, { reason: disputeReason, rating });
      toast.success('Đã gửi phản hồi! Đội điều phối sẽ xem xét và cho xử lý lại nếu cần.', 'Đã gửi phản hồi');
      setIncident(res.data);
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, 'Lỗi khi gửi khiếu nại'), 'Thông báo');
    } finally {
      setIsSubmittingDispute(false);
    }
  };

  // Admin ra lệnh thi công lại (Rework) hoặc bác bỏ nghiệm thu (PENDING_ACCEPTANCE -> REWORK_REQUIRED)
  const handleReworkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    if (!reworkInstructions || reworkInstructions.trim().length < 10) {
      toast.warning('Bạn hãy ghi rõ yêu cầu sửa lại tối thiểu 10 ký tự để đội thi công dễ xử lý nhé.');
      return;
    }

    setIsSubmittingRework(true);
    try {
      const res =
        incident.status === 'PENDING_ACCEPTANCE'
          ? await incidentApi.reviewAcceptance(incident.id, {
              approved: false,
              reworkReason: reworkInstructions.trim(),
              notes: reworkInstructions.trim(),
            })
          : await incidentApi.reworkIncident(incident.id, { instructions: reworkInstructions, priority: 'HIGH' });
      toast.success('Đã gửi yêu cầu sửa lại cho kỹ thuật viên!', 'Yêu cầu làm lại');
      setIncident(res.data);
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, 'Lỗi khi phát lệnh thi công lại'), 'Thông báo');
    } finally {
      setIsSubmittingRework(false);
    }
  };

  // Admin duyệt nghiệm thu (PENDING_ACCEPTANCE -> CLOSED hoặc PENDING_INSPECTION -> RESOLVED)
  const handleApproveInspection = async () => {
    if (!incident) return;
    try {
      const res =
        incident.status === 'PENDING_ACCEPTANCE'
          ? await incidentApi.reviewAcceptance(incident.id, {
              approved: true,
              notes: feedbackComments.trim() || 'Kiểm tra đạt yêu cầu.',
            })
          : await incidentApi.approveInspection(incident.id, { notes: feedbackComments });
      toast.success('Đã xác nhận mặt đường đạt yêu cầu!', 'Nghiệm thu thành công');
      setIncident(res.data);
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, 'Lỗi khi phê duyệt nghiệm thu'), 'Thông báo');
    }
  };

  // Helper tính cự ly địa lý (Haversine Formula - Đơn vị: km)
  const calculateDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10;
  };

  const getEstimatedTravelMinutes = (distanceKm: number): number => {
    return Math.max(5, Math.round((distanceKm / 22) * 60) + 3);
  };

  const checkZoneMatch = (
    incidentAddress?: string,
    teamZone?: string,
    teamCorridor?: string,
    teamBaseAddress?: string,
    distKm?: number
  ): { isMatch: boolean; districtLabel: string } => {
    if (!incidentAddress) {
      return { isMatch: false, districtLabel: 'Chưa rõ địa bàn' };
    }
    const addr = incidentAddress.toLowerCase();
    const base = (teamBaseAddress || '').toLowerCase();
    const zone = (teamZone || '').toLowerCase();

    // 1. Cự ly phản ứng nhanh từ trụ sở
    if (distKm !== undefined && distKm <= 10.0) {
      return { isMatch: true, districtLabel: `Bán kính phản ứng nhanh (${distKm.toFixed(1)} km)` };
    }

    if (teamZone && (teamZone.toLowerCase().includes('khẩn cấp') || teamZone.toLowerCase().includes('toàn thành phố') || teamZone.toLowerCase().includes('24/7'))) {
      return { isMatch: true, districtLabel: 'Toàn TP Hà Nội (Khẩn cấp 24/7)' };
    }

    const locations = [
      'đà nẵng', 'hải châu', 'thanh khê', 'sơn trà', 'ngũ hành sơn', 'liên chiểu', 'cẩm lệ', 'hòa vang',
      'hà nội', 'cầu giấy', 'đống đa', 'thanh xuân', 'ba đình', 'hoàn kiếm', 'hai bà trưng', 'tây hồ', 'hà đông', 'nam từ liêm', 'bắc từ liêm', 'hoàng mai', 'long biên', 'hoài đức',
      'hồ chí minh', 'sài gòn', 'thủ đức', 'bình chánh', 'quận 1', 'quận 3', 'quận 7', 'bình thạnh', 'gò vấp', 'tân bình',
      'hải phòng', 'nghệ an', 'vinh', 'thừa thiên huế', 'huế', 'đắk lắk', 'buôn ma thuột', 'cần thơ', 'đồng nai', 'biên hòa',
      'hà nam', 'thanh liêm', 'phủ lý', 'ninh bình', 'nam định', 'quảng ninh', 'hạ long', 'thanh hóa', 'bắc ninh', 'thái nguyên', 'khánh hòa', 'nha trang'
    ];

    for (const loc of locations) {
      if ((base.includes(loc) || zone.includes(loc)) && addr.includes(loc)) {
        return { isMatch: true, districtLabel: `Cùng khu vực (${loc.toUpperCase()})` };
      }
    }

    if (teamCorridor) {
      const corridors = teamCorridor.toLowerCase().split(/[&,+/()]/).map((s) => s.trim()).filter((s) => s.length > 3);
      for (const c of corridors) {
        if (c && addr.includes(c)) {
          return { isMatch: true, districtLabel: 'Cùng tuyến đường phụ trách' };
        }
      }
    }

    if (distKm !== undefined && distKm <= 25.0) {
      return { isMatch: true, districtLabel: `Cùng phạm vi hoạt động (${distKm.toFixed(1)} km)` };
    }

    if (distKm !== undefined) {
      if (distKm <= 80.0) {
        return { isMatch: false, districtLabel: `Địa bàn lân cận (${distKm.toFixed(0)} km)` };
      }
      return { isMatch: false, districtLabel: `Ngoại tỉnh (${distKm.toFixed(0)} km)` };
    }

    return { isMatch: false, districtLabel: 'Ngoại vùng' };
  };

  // Helper lấy tọa độ sự cố (có fallback tâm quận Hà Nội nếu chưa có GPS)
  const getIncidentCoordinates = (inc: Incident | null): { lat: number; lon: number } => {
    let lat = inc?.latitude;
    let lon = inc?.longitude;

    if ((!lat || !lon) && inc?.address) {
      const addr = inc.address.toLowerCase();
      if (addr.includes('cầu giấy')) { lat = 21.0333; lon = 105.7939; }
      else if (addr.includes('đống đa')) { lat = 21.0181; lon = 105.8272; }
      else if (addr.includes('thanh xuân')) { lat = 20.9980; lon = 105.8083; }
      else if (addr.includes('ba đình')) { lat = 21.0341; lon = 105.8239; }
      else { lat = 21.0285; lon = 105.8048; }
    }
    return { lat: lat || 21.0285, lon: lon || 105.8048 };
  };

  const getTeamCoordinates = (team: Team): { lat: number; lon: number } => {
    let baseLat = team.baseLatitude;
    let baseLon = team.baseLongitude;
    if (!baseLat || !baseLon) {
      const zone = (team.zoneName || '').toLowerCase();
      if (zone.includes('cầu giấy')) { baseLat = 21.0333; baseLon = 105.7939; }
      else if (zone.includes('đống đa')) { baseLat = 21.0181; baseLon = 105.8272; }
      else if (zone.includes('thanh xuân')) { baseLat = 20.9980; baseLon = 105.8083; }
      else if (zone.includes('ba đình')) { baseLat = 21.0341; baseLon = 105.8239; }
      else { baseLat = 21.0022; baseLon = 105.7895; }
    }
    return { lat: baseLat, lon: baseLon };
  };

  const fetchDrivingRoutes = (candidateTeams: Team[], inc: Incident | null) => {
    if (!inc) return;
    const incPos = getIncidentCoordinates(inc);

    candidateTeams.forEach((team) => {
      const teamPos = getTeamCoordinates(team);
      routingService.getRoute(teamPos.lat, teamPos.lon, incPos.lat, incPos.lon).then((route) => {
        setRouteDetails((prev) => ({
          ...prev,
          [team.id]: route,
        }));
      }).catch(() => {});
    });
  };

  const getTeamDistanceAndEta = (team: Team, inc: Incident | null) => {
    const incPos = getIncidentCoordinates(inc);
    const teamPos = getTeamCoordinates(team);

    const cachedRoute = routeDetails[team.id];
    const distKm = cachedRoute
      ? cachedRoute.distanceKm
      : calculateDistanceKm(incPos.lat, incPos.lon, teamPos.lat, teamPos.lon);

    const etaMinutes = cachedRoute
      ? cachedRoute.durationMinutes
      : getEstimatedTravelMinutes(distKm);

    const isDrivingRoute = cachedRoute?.isDrivingRoute ?? false;
    const polyline = cachedRoute?.polylineCoordinates;
    const zoneResult = checkZoneMatch(inc?.address, team.zoneName, team.corridor, team.baseAddress, distKm);

    // Thuật toán chấm điểm phù hợp chuẩn hóa (Thang 100 điểm, bảo đảm phân hóa rõ rệt):
    // - Điểm cơ sở: 70 điểm
    // - Cùng địa bàn phụ trách: +15 điểm
    // - Trạng thái rảnh việc (0 việc): +20 điểm (ưu tiên cao nhất phân bổ lực lượng)
    // - Đang có việc (1-2 việc): trừ 5 điểm / việc
    // - Phạt quá tải (>= 3 việc): trừ 30 điểm cố định + 5 điểm cho mỗi việc dở dang
    // - Cự ly di chuyển đường bộ (Hàm suy giảm mượt mà theo ngưỡng địa lý, tránh âm điểm đột ngột):
    //   + dist <= 5km: 0 điểm phạt
    //   + 5 < dist <= 25km: trừ 0.8 điểm / km (tối đa 16 điểm)
    //   + 25 < dist <= 100km: 16 điểm + (dist - 25) * 0.3 điểm (tối đa 38.5 điểm)
    //   + dist > 100km: 38.5 điểm + (dist - 100) * 0.04 điểm (tối đa 55 điểm phạt)
    const tasks = team.activeTaskCount || 0;
    const isMatch = zoneResult.isMatch ? 1 : 0;
    const isAvailable = tasks === 0 ? 1 : 0;
    const overloadPenalty = tasks >= 3 ? 30 : 0;
    const taskPenalty = tasks * 5;

    let distancePenalty = 0;
    if (distKm <= 5) {
      distancePenalty = 0;
    } else if (distKm <= 25) {
      distancePenalty = (distKm - 5) * 0.8;
    } else if (distKm <= 100) {
      distancePenalty = 16 + (distKm - 25) * 0.3;
    } else {
      distancePenalty = Math.min(55, 38.5 + (distKm - 100) * 0.04);
    }

    const baseScore = 70;
    const rawScore = baseScore + (isMatch * 15) + (isAvailable * 20) - distancePenalty - taskPenalty - overloadPenalty;
    const score = Math.min(100, Math.max(10, Math.round(rawScore)));

    return { distKm, etaMinutes, zoneResult, isDrivingRoute, polyline, teamPos, incPos, score };
  };

  // Helper sắp xếp tổ đội thông minh theo điểm phù hợp & Tie-breaking đa tầng
  const getSortedTeamsForSelection = (candidateTeams: Team[], inc: Incident | null) => {
    return [...candidateTeams].sort((a, b) => {
      const infoA = getTeamDistanceAndEta(a, inc);
      const infoB = getTeamDistanceAndEta(b, inc);

      // 1. So khớp điểm phù hợp tổng hợp (Chênh lệch từ 2 điểm trở lên)
      if (Math.abs(infoB.score - infoA.score) >= 2) {
        return infoB.score - infoA.score;
      }

      // 2. Tie-breaker 1: Ưu tiên trạng thái rảnh việc (AVAILABLE > BUSY > OVERLOADED)
      const tasksA = a.activeTaskCount || 0;
      const tasksB = b.activeTaskCount || 0;
      if (tasksA !== tasksB) {
        return tasksA - tasksB;
      }

      // 3. Tie-breaker 2: Ưu tiên cự ly gần hơn
      if (Math.abs(infoA.distKm - infoB.distKm) > 0.1) {
        return infoA.distKm - infoB.distKm;
      }

      // 4. Tie-breaker 3: Ưu tiên cùng địa bàn phụ trách
      if (infoA.zoneResult.isMatch !== infoB.zoneResult.isMatch) {
        return infoB.zoneResult.isMatch ? 1 : -1;
      }

      return a.name.localeCompare(b.name);
    });
  };

  const openAssignInspectionModalDirect = () => {
    const candidates = teams.filter(t => t.teamType === 'INSPECTION' || t.teamType === 'EMERGENCY');
    const sorted = getSortedTeamsForSelection(candidates.length > 0 ? candidates : teams, incident);
    if (sorted.length > 0) {
      setInspectionTeamId(sorted[0].id);
    }
    const isHotspot = Boolean(incident?.upvoteCount && incident.upvoteCount >= 5);
    const isElevated = Boolean(incident?.upvoteCount && incident.upvoteCount >= 3);
    const defPri: Priority = (isHotspot || incident?.severity === 'CRITICAL') ? 'CRITICAL' : (isElevated || incident?.severity === 'HIGH') ? 'HIGH' : 'NORMAL';
    setInspectionPriority(defPri);
    fetchDrivingRoutes(candidates.length > 0 ? candidates : teams, incident);
    setIsAssignInspectionOpen(true);
  };

  const handleOpenAssignInspectionModal = () => {
    if (incident && incident.status !== 'VERIFIED') {
      setSkipStepKind('UNVERIFIED_INSPECTION');
      return;
    }
    openAssignInspectionModalDirect();
  };

  const openAssignConstructionModalDirect = () => {
    // Nếu chưa có biên bản khảo sát hiện trường -> kích hoạt quy trình Fast-Track khẩn cấp
    const isFastTrack = !incident?.inspection;
    setFastTrackReason(
      isFastTrack
        ? 'Sự cố khẩn cấp trên tuyến giao thông trọng điểm, cần can thiệp xử lý ngay để bảo đảm an toàn'
        : ''
    );

    const candidates = teams.filter(t => t.teamType === 'CONSTRUCTION' || t.teamType === 'EMERGENCY');
    const sorted = getSortedTeamsForSelection(candidates.length > 0 ? candidates : teams, incident);
    if (sorted.length > 0) {
      setConstructionTeamId(sorted[0].id);
    }
    const isHotspot = Boolean(incident?.upvoteCount && incident.upvoteCount >= 5);
    const isElevated = Boolean(incident?.upvoteCount && incident.upvoteCount >= 3);
    const defPri: Priority = (isHotspot || incident?.severity === 'CRITICAL') ? 'CRITICAL' : (isElevated || incident?.severity === 'HIGH') ? 'HIGH' : 'NORMAL';
    setConstructionPriority(defPri);
    const slaHours = (isHotspot || incident?.severity === 'CRITICAL') ? 4 : (isElevated || incident?.severity === 'HIGH') ? 24 : incident?.severity === 'MEDIUM' ? 72 : 168;
    const date = incident?.plannedDeadline
      ? new Date(incident.plannedDeadline)
      : new Date(Date.now() + slaHours * 3600 * 1000);
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000);
    setPlannedDeadline(localDate.toISOString().slice(0, 16));
    fetchDrivingRoutes(candidates.length > 0 ? candidates : teams, incident);
    setIsAssignConstructionOpen(true);
  };

  const handleOpenAssignConstructionModal = () => {
    if (incident && incident.status !== 'INSPECTED' && !incident.inspection) {
      setSkipStepKind('UNINSPECTED_CONSTRUCTION');
      return;
    }
    openAssignConstructionModalDirect();
  };

  useEffect(() => {
    if (user?.role === 'ROLE_ADMIN') {
      incidentApi.getTeams().then((res) => {
        const teamList = res.data || [];
        setTeams(teamList);
        const candidates = teamList.filter((t: any) => t.teamType === 'INSPECTION' || t.teamType === 'EMERGENCY');
        const sorted = getSortedTeamsForSelection(candidates.length > 0 ? candidates : teamList, incident);
        if (sorted.length > 0) setInspectionTeamId(sorted[0].id);

        const constrCandidates = teamList.filter((t: any) => t.teamType === 'CONSTRUCTION' || t.teamType === 'EMERGENCY');
        const sortedConstr = getSortedTeamsForSelection(constrCandidates.length > 0 ? constrCandidates : teamList, incident);
        if (sortedConstr.length > 0) setConstructionTeamId(sortedConstr[0].id);
      }).catch(() => {});
    }
  }, [user, incident]);

  const handleAssignInspectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    setIsSubmittingDispatch(true);
    try {
      await incidentApi.assignInspection(incident.id, {
        teamId: inspectionTeamId,
        priority: inspectionPriority,
        notes: inspectionNotes.trim(),
      });
      toast.success(`Đã giao khảo sát ${incident.ticketCode} cho tổ khảo sát!`, 'Giao việc thành công');
      setIsAssignInspectionOpen(false);
      fetchDossier();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể giao khảo sát'), 'Lỗi điều phối');
    } finally {
      setIsSubmittingDispatch(false);
    }
  };

  const handleAssignConstructionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    if (!constructionTeamId) {
      toast.warning('Bạn hãy chọn tổ thi công phụ trách nhé.', 'Chưa chọn tổ đội');
      return;
    }
    if (!workPlan || workPlan.trim().length < 10) {
      toast.warning('Bạn hãy nhập phương án xử lý tối thiểu 10 ký tự nhé.', 'Phương án hơi ngắn');
      return;
    }

    const isFastTrack = !incident.inspection;
    if (isFastTrack) {
      if (!fastTrackReason || fastTrackReason.trim().length < 10) {
        toast.warning(
          'Khi chọn xử lý nhanh bỏ qua bước khảo sát, bạn hãy ghi lý do tối thiểu 10 ký tự nhé.',
          'Thiếu lý do xử lý nhanh'
        );
        return;
      }
    }

    if (plannedDeadline) {
      const deadlineDate = new Date(plannedDeadline);
      if (deadlineDate <= new Date()) {
        toast.warning('Hạn hoàn thành cần nằm ở thời điểm sau hiện tại nhé.', 'Hạn hoàn thành chưa hợp lệ');
        return;
      }
    }
    setIsSubmittingDispatch(true);
    try {
      await incidentApi.assignConstruction(incident.id, {
        teamId: constructionTeamId,
        priority: constructionPriority,
        workPlan: workPlan.trim(),
        plannedDeadline: plannedDeadline ? new Date(plannedDeadline).toISOString() : undefined,
        safetyNotes: safetyNotes ? safetyNotes.trim() : undefined,
        isFastTrack: isFastTrack ? true : undefined,
        fastTrackReason: isFastTrack ? fastTrackReason.trim() : undefined,
      });
      toast.success(
        isFastTrack
          ? `Đã bật xử lý nhanh và giao thi công ${incident.ticketCode}!`
          : `Đã giao việc thi công ${incident.ticketCode} cho tổ thi công!`,
        'Giao việc thành công'
      );
      setIsAssignConstructionOpen(false);
      fetchDossier();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể giao thi công'), 'Lỗi điều phối');
    } finally {
      setIsSubmittingDispatch(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    if (!rejectionReason || rejectionReason.trim().length < 10) {
      toast.warning('Bạn hãy ghi rõ lý do từ chối tối thiểu 10 ký tự nhé.', 'Lý do hơi ngắn');
      return;
    }
    setIsSubmittingDispatch(true);
    try {
      await incidentApi.rejectIncident(incident.id, { rejectionReason: rejectionReason.trim() });
      toast.warning(`Đã từ chối tiếp nhận sự cố ${incident.ticketCode}`, 'Từ chối tiếp nhận');
      setIsRejectOpen(false);
      fetchDossier();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể từ chối sự cố'), 'Thông báo');
    } finally {
      setIsSubmittingDispatch(false);
    }
  };

  // Admin thẩm định xác nhận sự cố hợp lệ (chuyển AI_ANALYZED -> VERIFIED)
  const handleRejectInspectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    if (!inspectionRevisionReason || inspectionRevisionReason.trim().length < 10) {
      toast.warning('Bạn hãy ghi rõ nội dung cần khảo sát lại tối thiểu 10 ký tự nhé.', 'Nội dung hơi ngắn');
      return;
    }
    setIsSubmittingDispatch(true);
    try {
      await incidentApi.rejectInspectionReport(incident.id, { reason: inspectionRevisionReason.trim() });
      toast.warning(`Đã gửi yêu cầu khảo sát lại cho ${incident.ticketCode}`, 'Yêu cầu khảo sát lại');
      setIsRejectInspectionOpen(false);
      setInspectionRevisionReason('');
      fetchDossier();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Lỗi khi yêu cầu khảo sát lại'), 'Thông báo');
    } finally {
      setIsSubmittingDispatch(false);
    }
  };

  const handleDelaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    if (!delayReasonInput || delayReasonInput.trim().length < 10) {
      toast.warning('Bạn hãy ghi rõ lý do chậm tiến độ tối thiểu 10 ký tự nhé.', 'Lý do hơi ngắn');
      return;
    }
    try {
      await incidentApi.reportDelayReason(incident.id, { delayReason: delayReasonInput.trim() });
      toast.success('Đã gửi lý do chậm tiến độ tới đội điều phối!', 'Đã gửi báo cáo');
      setIsDelayModalOpen(false);
      setDelayReasonInput('');
      fetchDossier();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Lỗi khi gửi báo cáo'), 'Thông báo');
    }
  };

  const handleVerifyIncident = async () => {
    if (!incident) return;
    try {
      const res = await incidentApi.verifyIncident(incident.id);
      toast.success('Đã xác nhận sự cố hợp lệ!', 'Xác nhận hồ sơ');
      setIncident(res.data);
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, 'Lỗi khi xác nhận sự cố'), 'Thông báo');
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-sm text-on-surface-variant font-medium">Đang tải hồ sơ sự cố...</div>;
  }

  if (!incident) {
    return (
      <div className="p-8 max-w-md mx-auto my-12 bg-white rounded-lg border border-slate-200 text-center flex flex-col items-center gap-3 shadow-xs">
        <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-lg border border-rose-200">✕</div>
        <div>
          <h2 className="font-semibold text-base text-slate-900">Không tìm thấy hồ sơ sự cố</h2>
          <p className="text-xs text-slate-500 mt-1">Sự cố này không tồn tại hoặc đã bị xóa khỏi hệ thống.</p>
        </div>
        <Link
          to="/report"
          className="mt-2 px-4 py-2 rounded-md bg-blue-600 text-white font-medium text-xs hover:bg-blue-700 transition-colors shadow-xs"
        >
          Tạo báo cáo mới
        </Link>
      </div>
    );
  }

  const actualResolutionMaterials = parseMaterialsJson(incident.resolution?.actualMaterialsJson);

  const renderActualMaterialsBlock = () => {
    if (actualResolutionMaterials.length === 0) return null;
    return (
      <div className="p-3 rounded-lg bg-emerald-50/50 border border-emerald-200/80 flex flex-col gap-1.5 text-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="font-semibold text-emerald-950 flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-emerald-600" />
            <span>Vật tư thực tế đội thi công đã dùng:</span>
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white text-emerald-700 border border-emerald-200">
            Đã hoàn thành thi công
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {actualResolutionMaterials.map((m, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-white border border-emerald-200/70 text-[11px]">
              <span className="text-slate-600 truncate" title={m.note ? `${m.label} — ${m.note}` : m.label}>
                {m.label}
              </span>
              <span className="font-mono font-semibold text-emerald-800 shrink-0">{m.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5 py-3">
      {/* Breadcrumbs */}
      <div className="flex items-center justify-between">
        <Link
          to={
            user?.role === 'ROLE_ADMIN'
              ? '/reports'
              : user?.role === 'ROLE_STAFF'
                ? user?.teamType === 'CONSTRUCTION'
                  ? '/construction-tasks'
                  : '/inspection-tasks'
                : user?.role === 'ROLE_CITIZEN'
                  ? '/my-reports'
                  : '/map'
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isAuthenticated ? 'Quay lại danh sách sự cố' : 'Quay lại bản đồ sự cố'}</span>
        </Link>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const ok = openOfficialDossierPrintWindow(incident, auditLogs);
              if (!ok) {
                toast.warning('Trình duyệt đang chặn cửa sổ bật lên (Pop-up). Vui lòng cho phép để in/lưu PDF.');
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            title="In hoặc lưu PDF Biên bản nghiệm thu chuẩn A4"
          >
            <Printer className="w-3.5 h-3.5 text-blue-600" />
            <span>Xuất Biên bản / PDF</span>
          </button>
          <span className="font-mono text-xs text-slate-500 hidden sm:inline">
            Mã phản ánh: {incident.ticketCode?.startsWith('#') ? incident.ticketCode : `#${incident.ticketCode}`}
          </span>
        </div>
      </div>

      {/* Header Banner */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <StatusBadge status={incident.status} />
            <span className="font-mono text-xs font-semibold text-slate-700">Mã: {incident.ticketCode}</span>
            <span className="text-xs text-slate-500 font-mono">
              Báo cáo: {new Date(incident.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">{incident.title}</h1>
          <p className="text-xs text-slate-600">{incident.address}</p>
        </div>

        {/* Nút & Huy Hiệu Đồng Tình (Upvote) & Quick Actions */}
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {/* GIAI ĐOẠN 2 & 3: SUBMITTED / AI_ANALYZED / VERIFIED -> Admin Điều phối linh hoạt (Khảo sát hoặc Thi công trực tiếp) hoặc Từ Chối */}
          {user?.role === 'ROLE_ADMIN' && ['SUBMITTED', 'AI_ANALYZED', 'VERIFIED'].includes(incident.status) && (
            <>
              <div className="relative inline-block text-left">
                <button
                  type="button"
                  onClick={() => setIsDispatchMenuOpen(!isDispatchMenuOpen)}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                  title="Chọn phương án điều phối công việc"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Điều phối xử lý</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${isDispatchMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isDispatchMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setIsDispatchMenuOpen(false)} />
                    <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white shadow-xl border border-slate-200 py-1.5 z-40 text-left animate-in fade-in zoom-in-95 duration-100">
                      <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                        Chọn cách xử lý sự cố
                      </div>

                      {['SUBMITTED', 'AI_ANALYZED'].includes(incident.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsDispatchMenuOpen(false);
                            handleVerifyIncident();
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-teal-50 flex items-start gap-2.5 transition-colors cursor-pointer group border-b border-slate-100"
                        >
                          <div className="w-6 h-6 rounded-md bg-teal-100 text-teal-700 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-teal-600 group-hover:text-white transition-colors">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-800 group-hover:text-teal-700">Xác nhận hợp lệ</div>
                            <div className="text-[11px] text-slate-500 leading-tight mt-0.5">Chuyển sang Đã xác nhận &amp; +50đ uy tín</div>
                          </div>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setIsDispatchMenuOpen(false);
                          handleOpenAssignInspectionModal();
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-start gap-2.5 transition-colors cursor-pointer group"
                      >
                        <div className="w-6 h-6 rounded-md bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                          <Compass className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-800 group-hover:text-blue-700">1. Giao tổ khảo sát</div>
                          <div className="text-[11px] text-slate-500 leading-tight mt-0.5">Kiểm tra thực tế & đo đạc tại chỗ</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsDispatchMenuOpen(false);
                          handleOpenAssignConstructionModal();
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-emerald-50 flex items-start gap-2.5 transition-colors cursor-pointer group border-t border-slate-100"
                      >
                        <div className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                          <HardHat className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-800 group-hover:text-emerald-700 flex items-center gap-1.5">
                            <span>2. Giao thi công trực tiếp</span>
                            {(incident.severity === 'CRITICAL' || Boolean(incident.upvoteCount && incident.upvoteCount >= 5)) && (
                              <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1 py-0.2 rounded border border-amber-300">Khẩn</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 leading-tight mt-0.5">Bỏ qua khảo sát, sửa chữa ngay</div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <button
                onClick={() => setIsRejectOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title="Từ chối nếu phản ánh không hợp lệ hoặc bị trùng"
              >
                <X className="w-3.5 h-3.5" />
                <span>Từ chối</span>
              </button>
            </>
          )}

          {/* GIAI ĐOẠN 4: Đang trong quá trình khảo sát */}
          {user?.role === 'ROLE_ADMIN' && ['INSPECTION_ASSIGNED', 'INSPECTING'].includes(incident.status) && (
            <div className="px-2.5 py-1.5 rounded-md bg-sky-50 border border-sky-200 text-sky-700 text-xs font-medium flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              <span>Đang khảo sát hiện trường</span>
            </div>
          )}

          {/* GIAI ĐOẠN 5: Đã khảo sát xong (INSPECTED) -> Admin duyệt kết quả và Giao thi công */}
          {user?.role === 'ROLE_ADMIN' && incident.status === 'INSPECTED' && (
            <>
              <button
                onClick={handleOpenAssignConstructionModal}
                className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title="Duyệt phương án và giao đội thi công"
              >
                <HardHat className="w-3.5 h-3.5" />
                <span>Duyệt & giao thi công</span>
              </button>

              <button
                onClick={() => setIsRejectInspectionOpen(true)}
                className="px-2.5 py-1.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title="Yêu cầu đo đạc lại hoặc bổ sung thông tin"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Yêu cầu khảo sát lại</span>
              </button>
            </>
          )}

          {/* GIAI ĐOẠN 6: Đang trong quá trình thi công */}
          {user?.role === 'ROLE_ADMIN' && ['ASSIGNED', 'IN_PROGRESS'].includes(incident.status) && (
            <div className="px-2.5 py-1.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium flex items-center gap-1.5">
              <HardHat className="w-3.5 h-3.5" />
              <span>Đang thi công sửa chữa</span>
            </div>
          )}
          {user?.role === 'ROLE_ADMIN' && (incident.status === 'PENDING_ACCEPTANCE' || incident.status === 'PENDING_INSPECTION') && (
            <button
              onClick={handleApproveInspection}
              className="px-3 py-1.5 rounded-md bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Duyệt nghiệm thu</span>
            </button>
          )}
          {/* Nút Đồng tình chỉ hiển thị cho người dân (ROLE_CITIZEN) hoặc khách vãng lai, ẩn hoàn toàn đối với Quản trị viên và Kỹ thuật viên */}
          {user?.role !== 'ROLE_ADMIN' && user?.role !== 'ROLE_STAFF' && (
            <button
              onClick={handleUpvote}
              disabled={isUpvoting || incident.status === 'RESOLVED' || incident.status === 'CLOSED'}
              className="px-3.5 py-1.5 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-medium text-xs flex items-center gap-1.5 transition-colors disabled:opacity-60 shadow-xs cursor-pointer"
              title="Bấm đồng tình để ưu tiên xử lý sớm hơn"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>{incident.upvoteCount || 1} Đồng tình</span>
            </button>
          )}
        </div>
      </div>

      {/* Stepper Tiến Độ 7 Pha Chuẩn */}
      <Timeline
        status={incident.status}
        isRework={Boolean(incident.reworkReason || (incident.reworkCount && incident.reworkCount > 0))}
        reworkCount={incident.reworkCount}
        isDisputed={incident.flag === 'DISPUTED'}
        isInspectionSkipped={isInspectionSkipped}
        rejectionReason={incident.rejectionReason}
      />

      {/* Nhật ký luân chuyển trạng thái & thẩm định (Audit Log từ CSDL) */}
      {auditLogs.length > 0 && (
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">
              Nhật ký luân chuyển & thẩm định ({auditLogs.length})
            </span>
            <span className="text-[11px] text-slate-500">Ghi nhận tự động từ máy chủ</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
            {auditLogs.map((logItem) => (
              <div key={logItem.id} className="py-2 flex flex-col sm:flex-row sm:items-start justify-between gap-1 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      {logItem.action}
                    </span>
                    {logItem.fromStatus && logItem.toStatus && logItem.fromStatus !== logItem.toStatus && (
                      <span className="text-[11px] text-slate-600">
                        {logItem.fromStatus} → <strong>{logItem.toStatus}</strong>
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500">
                      bởi <strong className="text-slate-700">{logItem.actorName || 'Hệ thống'}</strong>
                    </span>
                  </div>
                  {logItem.notes && (
                    <p className="text-[11px] text-slate-600 leading-relaxed">{logItem.notes}</p>
                  )}
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {new Date(logItem.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bố cục 2 Cột Đối Chiếu */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Cột Trái: Ảnh AI và Bounding Box (6 Cột) */}
        <div className="md:col-span-6 flex flex-col gap-4">
          <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Ảnh hiện trường & vùng AI nhận diện</span>
              <span className="font-mono text-xs font-medium text-blue-700">
                {incident.aiDetection && incident.aiDetection.className !== 'NONE'
                  ? (() => {
                      const boxes = incident.aiDetection.boxes || [];
                      const counts: Record<string, number> = {};
                      for (const b of boxes) {
                        counts[b.className] = (counts[b.className] || 0) + 1;
                      }
                      const parts: string[] = [];
                      if (counts['POTHOLE']) parts.push(`${counts['POTHOLE']} Ổ gà`);
                      if (counts['ROAD_CRACK']) parts.push(`${counts['ROAD_CRACK']} Vết nứt`);
                      if (counts['ROAD_FLOODING']) parts.push(`${counts['ROAD_FLOODING']} Ngập úng`);
                      if (counts['ROAD_OBSTACLE']) parts.push(`${counts['ROAD_OBSTACLE']} Vật cản`);

                      if (parts.length > 1) {
                        return `AI nhận diện đa sự cố: ${parts.join(' & ')} (${(incident.aiDetection.confidence * 100).toFixed(1)}%)`;
                      }
                      const singleName = incident.aiDetection.className === 'POTHOLE' ? 'Ổ gà' :
                        incident.aiDetection.className === 'ROAD_CRACK' ? 'Vết nứt' :
                        incident.aiDetection.className === 'ROAD_FLOODING' ? 'Ngập úng' :
                        incident.aiDetection.className === 'ROAD_OBSTACLE' ? 'Vật cản' : incident.aiDetection.className;
                      return `AI nhận diện: ${boxes.length > 1 ? `${boxes.length} vị trí ` : ''}${singleName} (${(incident.aiDetection.confidence * 100).toFixed(1)}%)`;
                    })()
                  : 'AI: Chưa phát hiện hư hỏng'}
              </span>
            </div>

            <ImageCanvasWithBBox
              imageUrl={incident.imageUrl}
              aiDetection={incident.aiDetection}
              className="min-h-[360px] md:h-[420px] w-full rounded-md overflow-hidden border border-slate-200"
            />

            <div className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-md border border-slate-100">
              <span className="font-semibold text-slate-800">Mô tả: </span>
              {incident.description}
            </div>
          </div>
        </div>

        {/* Cột Phải: Bản đồ GIS và Vị trí (6 Cột) */}
        <div className="md:col-span-6 flex flex-col gap-4">
          <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Vị trí sự cố trên bản đồ</span>
              <span className="font-mono text-xs text-slate-500 font-medium">OpenStreetMap</span>
            </div>

            <LeafletMap
              latitude={Number(incident.latitude)}
              longitude={Number(incident.longitude)}
              popupTitle={incident.ticketCode}
              className="h-72 w-full rounded-md border border-slate-200 overflow-hidden"
            />

            <div className="flex items-center justify-between text-xs font-mono text-slate-600 bg-slate-50 p-2.5 rounded-md border border-slate-100 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span>Người báo cáo: <b className="text-slate-900 font-sans">{incident.reporterName || 'Ẩn danh'}</b></span>
                {incident.reporterReputationScore !== undefined && incident.reporterReputationScore !== null && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200" title="Điểm uy tín của người gửi phản ánh">
                    <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                    {incident.reporterReputationScore} điểm uy tín
                  </span>
                )}
              </div>
              {incident.reporterPhone ? (
                <span>SĐT: {incident.reporterPhone}</span>
              ) : (
                <span className="text-slate-400">SĐT: Đã ẩn để bảo mật</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BIÊN BẢN KHẢO SÁT HIỆN TRƯỜNG HOẶC BANNER BỎ QUA KHẢO SÁT (FAST-TRACK) */}
      {isInspectionSkipped ? (
        <div className="bg-gradient-to-r from-amber-50/90 via-orange-50/40 to-white p-4.5 rounded-xl border border-amber-200 shadow-2xs flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Zap className="w-5 h-5 fill-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-amber-950">Quy trình xử lý nhanh</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  Bỏ qua bước khảo sát
                </span>
              </div>
              <p className="text-xs text-amber-800/90 mt-0.5">
                Sự cố này được chuyển thẳng sang sửa chữa ngay, không cần chờ khảo sát để sớm bảo đảm an toàn cho người đi đường.
              </p>
            </div>
          </div>
          <div className="text-xs text-amber-900 font-semibold px-3 py-1.5 bg-white rounded-lg border border-amber-200 shrink-0 shadow-2xs flex items-center gap-1.5">
            <HardHat className="w-4 h-4 text-emerald-600" />
            <span>Chuyển thẳng sang đội thi công</span>
          </div>
        </div>
      ) : (incident.inspection || ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED'].includes(incident.status)) ? (
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Kết quả khảo sát hiện trường
                  </h3>
                  {incident.inspection?.version && (
                    <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                      Phiên bản #{incident.inspection.version}
                    </span>
                  )}
                  {incident.inspection?.inspectionStatus === 'REVISE_REQUESTED' ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-300 animate-pulse">
                      Cần khảo sát lại / bổ sung
                    </span>
                  ) : incident.inspection?.inspectionStatus === 'APPROVED' ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Đã duyệt phương án
                    </span>
                  ) : incident.inspection ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                      Đã gửi kết quả
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 animate-pulse">
                      Đang khảo sát hiện trường
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Đơn vị khảo sát: <span className="font-medium text-slate-700">{incident.inspection?.inspectionTeamName || incident.inspectionTeamName || 'Tổ khảo sát'}</span>
                  {incident.inspection?.inspectorName && (
                    <span> • Người khảo sát: <span className="font-medium text-slate-700">{incident.inspection.inspectorName}</span></span>
                  )}
                  {incident.inspection?.inspectedAt && (
                    <span> • Thời gian: <span className="font-mono text-slate-600">{new Date(incident.inspection.inspectedAt).toLocaleString('vi-VN')}</span></span>
                  )}
                </p>
              </div>
            </div>

            {incident.status === 'INSPECTED' && user?.role === 'ROLE_ADMIN' && (
              <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Đã đủ thông tin để giao thi công</span>
              </span>
            )}
          </div>

          {/* Cảnh báo nếu Ban Quản lý đã yêu cầu khảo sát lại / bổ sung số liệu */}
          {(incident.inspection?.inspectionStatus === 'REVISE_REQUESTED' || (incident.rejectionReason && incident.status === 'INSPECTING')) && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <strong className="font-semibold text-amber-900">Đội điều phối nhờ kiểm tra hoặc bổ sung thêm thông tin:</strong>
                <p className="mt-1 italic font-medium text-amber-900">"{incident.inspection?.revisionReason || incident.rejectionReason}"</p>
                <div className="text-[11px] text-amber-700 mt-1">
                  Tổ khảo sát hãy đo lại kích thước ngoài hiện trường và cập nhật lại báo cáo nhé.
                </div>
              </div>
            </div>
          )}

          {incident.inspection ? (
            <div className="flex flex-col gap-4">
              {/* 4 Thẻ chỉ số kỹ thuật */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {/* 1. Kích thước đo đạc */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs hover:border-blue-200 transition-all flex flex-col justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                    <div className="w-5 h-5 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Ruler className="w-3.5 h-3.5" />
                    </div>
                    <span>Kích thước (D × R × S)</span>
                  </div>

                  <div>
                    {(() => {
                      if (incident.inspection.noDamageFound) {
                        return (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-xs">
                            Không phát hiện hư hỏng tại hiện trường
                          </span>
                        );
                      }

                      const raw = incident.inspection.estimatedSize || '1.2m x 0.8m x 6cm';
                      const confirmedCat = incident.inspection.confirmedCategory || incident.category;
                      const boq = calculateBoQ({ category: confirmedCat, sizeStr: raw });

                      if (boq.length > 0 || boq.areaM2 > 0) {
                        return (
                          <div className="flex flex-col gap-1">
                            <span className="font-mono text-xs sm:text-sm font-bold text-blue-900 leading-snug">
                              {boq.dimensionLabel} ({boq.depthLabel})
                            </span>
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200/70 text-blue-800 font-mono text-[10px] font-semibold">
                                S = {boq.areaStr}
                              </span>
                              {boq.volumeM3 > 0 && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200/70 text-indigo-800 font-mono text-[10px] font-semibold">
                                  V = {boq.volumeStr}
                                </span>
                              )}
                              {boq.summaryBadge && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/70 text-amber-800 font-mono text-[10px] font-semibold">
                                  {boq.summaryBadge}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <span className="font-mono text-sm font-bold text-blue-900">
                          {raw.replace(/\s*[xX*]\s*/g, ' × ')}
                        </span>
                      );
                    })()}
                  </div>

                  <span className="text-[10px] text-slate-500">Số đo thực tế tại lòng đường</span>
                </div>

                {/* 2. Phân loại & Mức độ */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-200 transition-all flex flex-col justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                    <div className="w-5 h-5 rounded-md bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <FileCheck className="w-3.5 h-3.5" />
                    </div>
                    <span>Xác nhận hiện trường</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap my-0.5">
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      {incident.inspection.confirmedCategory === 'POTHOLE' && 'Ổ gà'}
                      {incident.inspection.confirmedCategory === 'ROAD_CRACK' && 'Vết nứt mặt đường'}
                      {incident.inspection.confirmedCategory === 'ROAD_FLOODING' && 'Điểm ngập úng'}
                      {incident.inspection.confirmedCategory === 'ROAD_OBSTACLE' && 'Chướng ngại vật'}
                      {incident.inspection.confirmedCategory === 'COMPLEX_DAMAGE' && 'Đa sự cố'}
                      {!['POTHOLE', 'ROAD_CRACK', 'ROAD_FLOODING', 'ROAD_OBSTACLE', 'COMPLEX_DAMAGE'].includes(incident.inspection.confirmedCategory || '') && (incident.inspection.confirmedCategory || incident.category)}
                    </span>

                    {(() => {
                      const sev = incident.inspection.actualSeverity || incident.severity;
                      const sevMap: Record<string, { label: string; bg: string; text: string; border: string; dot: string }> = {
                        CRITICAL: { label: 'Khẩn cấp', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', dot: 'bg-rose-500 animate-pulse' },
                        HIGH: { label: 'Nghiêm trọng', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' },
                        MEDIUM: { label: 'Trung bình', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', dot: 'bg-blue-500' },
                        LOW: { label: 'Mức độ nhẹ', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' },
                      };
                      const c = sevMap[sev] || { label: sev || 'Bình thường', bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200', dot: 'bg-slate-400' };
                      return (
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border ${c.bg} ${c.text} ${c.border}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
                          {c.label}
                        </span>
                      );
                    })()}
                  </div>

                  <span className="text-[10px] text-slate-500">Đã kiểm tra tại hiện trường</span>
                </div>

                {/* 3. Mức độ ảnh hưởng giao thông */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs hover:border-amber-200 transition-all flex flex-col justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                    <div className="w-5 h-5 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                    </div>
                    <span>Ảnh hưởng giao thông</span>
                  </div>

                  <div className="my-0.5">
                    <span className={`inline-flex items-center gap-1 text-xs sm:text-sm font-bold ${
                      incident.inspection.trafficImpact === 'CRITICAL' ? 'text-rose-700' :
                      incident.inspection.trafficImpact === 'HIGH' ? 'text-amber-700' : 'text-slate-800'
                    }`}>
                      {incident.inspection.trafficImpact === 'CRITICAL' ? 'Nguy hiểm cao' :
                       incident.inspection.trafficImpact === 'HIGH' ? 'Ùn tắc / Nguy hiểm' :
                       incident.inspection.trafficImpact === 'MEDIUM' ? 'Ảnh hưởng vừa' : 'Ít ảnh hưởng'}
                    </span>
                  </div>

                  <span className="text-[10px] text-slate-500">Căn cứ ưu tiên xử lý</span>
                </div>

                {/* 4. Tọa độ thực địa & Độ chính xác */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-200 transition-all flex flex-col justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                    <div className="w-5 h-5 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <MapPin className="w-3.5 h-3.5" />
                    </div>
                    <span>Tọa độ thực địa</span>
                  </div>

                  <div className="my-0.5">
                    <span className="font-mono text-xs sm:text-sm font-bold text-slate-800">
                      {incident.inspection.actualLatitude ? `${Number(incident.inspection.actualLatitude).toFixed(4)}, ${Number(incident.inspection.actualLongitude).toFixed(4)}` : `${Number(incident.latitude).toFixed(4)}, ${Number(incident.longitude).toFixed(4)}`}
                    </span>
                  </div>

                  <span className="text-[10px] text-slate-500">
                    Sai số GPS: ±{incident.inspection.gpsAccuracy || incident.gpsAccuracy || 3.5}m
                  </span>
                </div>
              </div>

              {/* Bảng tính diện tích & khối lượng vật tư tự động (BoQ) */}
              {(() => {
                if (incident.inspection.noDamageFound) {
                  return (
                    <div className="p-3 bg-emerald-50/80 rounded-lg border border-emerald-200 text-xs shadow-2xs">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-900 mb-1">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Kết quả khảo sát: Không thấy hư hỏng tại hiện trường</span>
                      </div>
                      <p className="text-emerald-800">
                        {incident.inspection.reasonNoDamage || 'Hiện trường thông thoáng hoặc đã được khắc phục trước khi tổ khảo sát tiếp cận.'}
                      </p>
                    </div>
                  );
                }

                const confirmedCat = incident.inspection.confirmedCategory || incident.category;
                const boq = calculateBoQ({
                  category: confirmedCat,
                  sizeStr: incident.inspection.estimatedSize,
                });
                if (boq.length <= 0 && boq.areaM2 <= 0) return null;
                const resolvedMaterials = resolveBoQMaterials(boq, incident.inspection.boqMaterialsJson);

                return (
                  <div className="p-3 bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-slate-50 rounded-lg border border-blue-200/80 text-xs shadow-2xs flex flex-col gap-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-blue-900">
                        <Calculator className="w-4 h-4 text-blue-600" />
                        <span>Ước tính khối lượng & vật tư cần dùng:</span>
                      </div>
                      <span className="text-[10px] text-slate-600 font-mono bg-white/80 px-2 py-0.5 rounded border border-blue-100">
                        {boq.dimensionLabel} · {boq.depthLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
                      <div className="bg-white p-2.5 rounded-md border border-blue-100 shadow-2xs">
                        <span className="text-[10px] text-slate-500 block">{boq.card1Title}</span>
                        <span className="text-sm font-bold text-blue-700 font-mono">{boq.card1Value}</span>
                        <span className="text-[9px] text-slate-400 block mt-0.5">{boq.card1Sub}</span>
                      </div>
                      <div className="bg-white p-2.5 rounded-md border border-indigo-100 shadow-2xs">
                        <span className="text-[10px] text-slate-500 block">{boq.card2Title}</span>
                        <span className="text-sm font-bold text-indigo-700 font-mono">{boq.card2Value}</span>
                        <span className="text-[9px] text-slate-400 block mt-0.5">{boq.card2Sub}</span>
                      </div>
                      <div className="bg-white p-2.5 rounded-md border border-emerald-100 shadow-2xs">
                        <span className="text-[10px] text-slate-500 block">{boq.card3Title}</span>
                        <span className="text-sm font-bold text-emerald-700 font-mono">{boq.card3Value}</span>
                        <span className="text-[9px] text-slate-400 block mt-0.5">{boq.card3Sub}</span>
                      </div>
                    </div>

                    {resolvedMaterials.items.length > 0 && (
                      <div className="bg-white/90 rounded-md border border-blue-100/80 p-2.5 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                            <Package className="w-3.5 h-3.5 text-blue-600" />
                            <span>Vật tư & thiết bị dự kiến:</span>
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
                    )}

                    <span className="text-[10px] text-slate-500 italic">{boq.formulaNote}</span>
                  </div>
                );
              })()}

              {/* Giải pháp đề xuất & Ghi chú hiện trường */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-md bg-blue-50/60 border border-blue-100 flex flex-col gap-1">
                  <span className="font-semibold text-blue-900 flex items-center gap-1.5">
                    <HardHat className="w-3.5 h-3.5 text-blue-700" />
                    Phương án xử lý đề xuất:
                  </span>
                  <p className="text-slate-700 leading-relaxed">
                    {incident.inspection.proposedSolution || 'Cào bóc lớp hư hỏng, tưới dính bám và thảm bù bê tông nhựa hoàn trả mặt đường.'}
                  </p>
                </div>

                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex flex-col gap-1">
                  <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-slate-600" />
                    Ghi chú hiện trường & an toàn:
                  </span>
                  <p className="text-slate-600 leading-relaxed">
                    {incident.inspection.notes || 'Đã kiểm tra hiện trường, các phương tiện đi lại cần giảm tốc độ.'}
                  </p>
                </div>
              </div>

              {/* Thư viện ảnh khảo sát thực tế (Độc lập với ảnh người dân) */}
              {incident.inspection.inspectionPhotos && incident.inspection.inspectionPhotos.length > 0 && (
                <div className="flex flex-col gap-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-slate-600" />
                      Ảnh chụp thực tế từ tổ khảo sát ({incident.inspection.inspectionPhotos.length} ảnh):
                    </span>
                    <span className="text-[10px] text-slate-500 italic">Lưu riêng với ảnh người dân gửi ban đầu</span>
                  </div>
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {incident.inspection.inspectionPhotos.map((photo, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPreviewInspectionPhoto(photo)}
                        className="relative group w-24 h-24 rounded-lg overflow-hidden border border-slate-200 shrink-0 cursor-pointer shadow-xs hover:border-blue-500 transition-colors"
                      >
                        <img src={photo} alt={`Khảo sát #${idx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/60 text-white font-mono text-[9px]">
                          #{idx + 1}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-md bg-sky-50 border border-sky-100 flex items-center justify-between text-xs text-sky-800">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-600 shrink-0 animate-spin" />
                <span>Tổ khảo sát đang trên đường tới hiện trường để kiểm tra và đo đạc...</span>
              </div>
              <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-sky-200 text-sky-700 font-medium">
                SẮP CÓ SỐ LIỆU
              </span>
            </div>
          )}
        </div>
      ) : null}

      {/* KẾ HOẠCH & BIỆN PHÁP THI CÔNG SỬA CHỮA */}
      {(incident.assignedTeamName || incident.workPlan || ['ASSIGNED', 'IN_PROGRESS', 'PENDING_ACCEPTANCE', 'PENDING_INSPECTION', 'RESOLVED', 'CLOSED'].includes(incident.status)) && (
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <HardHat className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <span>Kế hoạch sửa chữa</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Đã duyệt phương án
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Đội thi công: <span className="font-medium text-slate-700">{incident.assignedTeamName || incident.assignment?.assignedToStaffName || 'Đội thi công'}</span>
                  {incident.inspection?.approvedByAdminName && (
                    <span> • Người duyệt: <span className="font-medium text-slate-700">{incident.inspection.approvedByAdminName}</span></span>
                  )}
                </p>
              </div>
            </div>

            {/* Hạn chót thi công (Deadline) */}
            {incident.plannedDeadline && (
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border ${
                new Date() > new Date(incident.plannedDeadline) && ['ASSIGNED', 'IN_PROGRESS'].includes(incident.status)
                  ? 'bg-rose-50 border-rose-300 text-rose-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}>
                <Calendar className="w-3.5 h-3.5" />
                <span>Hạn chót: <strong className="font-mono">{new Date(incident.plannedDeadline).toLocaleString('vi-VN')}</strong></span>
              </div>
            )}
          </div>

          {/* CẢNH BÁO QUÁ HẠN THI CÔNG (SLA OVERDUE) */}
          {incident.plannedDeadline && new Date() > new Date(incident.plannedDeadline) && ['ASSIGNED', 'IN_PROGRESS'].includes(incident.status) && (
            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-950 flex items-start justify-between flex-wrap gap-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold text-xs text-rose-900 uppercase">Lưu ý: Công trình đã quá hạn dự kiến</strong>
                  <p className="text-xs text-rose-800 mt-0.5">
                    Hạn dự kiến là <strong>{new Date(incident.plannedDeadline).toLocaleString('vi-VN')}</strong>. Công trình đang chậm hơn so với kế hoạch.
                  </p>
                </div>
              </div>
              {user?.role === 'ROLE_STAFF' && !incident.delayReason && (
                <button
                  type="button"
                  onClick={() => setIsDelayModalOpen(true)}
                  className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Báo cáo lý do chậm</span>
                </button>
              )}
            </div>
          )}

          {/* HIỂN THỊ GIẢI TRÌNH CHẬM TIẾN ĐỘ NẾU CÓ */}
          {incident.delayReason && (
            <div className="p-3 rounded-lg bg-slate-100 border border-slate-300 text-slate-800 text-xs flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5 text-slate-900">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  Lý do chậm tiến độ từ đội thi công:
                </span>
                <span className="font-mono text-[10px] text-slate-500">Đã gửi điều phối</span>
              </div>
              <p className="italic text-slate-700 font-medium">"{incident.delayReason}"</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
            {/* Phương án thi công */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1.5">
              <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Hammer className="w-3.5 h-3.5 text-emerald-600" />
                Phương án sửa chữa:
              </span>
              <p className="text-slate-700 leading-relaxed">
                {incident.workPlan || 'Tiến hành cào bóc phạm vi hư hỏng, vệ sinh lòng hố, tưới nhũ tương dính bám và thảm bù bê tông nhựa hạt mịn hoàn trả êm thuận kết cấu áo đường.'}
              </p>
            </div>

            {/* Phương án an toàn lao động & rào chắn */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1.5">
              <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                Bảo đảm an toàn & phân luồng xe:
              </span>
              <p className="text-slate-700 leading-relaxed">
                {incident.safetyNotes || 'Bố trí đầy đủ cọc tiêu chóp nón, biển báo hiệu công trường từ cự ly 50m, mặc áo phản quang và bố trí nhân viên hướng dẫn phân luồng phương tiện.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Khu vực Hành Động Nghiệp Vụ Theo Vai Trò */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-slate-900">Cập nhật xử lý & nghiệm thu</h3>

        {/* PHA 4.1: TRẠNG THÁI ASSIGNED */}
        {incident.status === 'ASSIGNED' && (
          user?.role === 'ROLE_STAFF' ? (
            <div className="flex items-center justify-between bg-blue-50 p-3.5 rounded-lg border border-blue-200">
              <div>
                <div className="font-semibold text-xs text-blue-900">Bạn đã được giao xử lý sự cố này</div>
                <div className="text-xs text-slate-600 mt-0.5">Hãy bấm bắt đầu khi bạn đã có mặt tại hiện trường nhé</div>
              </div>
              <button
                onClick={handleStartRepair}
                className="px-3.5 py-1.5 rounded-md bg-blue-600 text-white font-medium text-xs shadow-xs hover:bg-blue-700 flex items-center gap-1.5 transition-colors"
              >
                <Hammer className="w-3.5 h-3.5" />
                <span>Bắt đầu xử lý</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                <div>
                  <div className="font-medium text-xs text-slate-800">
                    Đã giao cho kỹ thuật viên: <span className="text-blue-700 font-semibold">{incident.assignment?.assignedToStaffName || 'Đội kỹ thuật'}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Đang chờ kỹ thuật viên tới hiện trường để bắt đầu sửa chữa.
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0">
                CHỜ CÓ MẶT
              </span>
            </div>
          )
        )}

        {/* PHA 4.2: TRẠNG THÁI IN_PROGRESS */}
        {incident.status === 'IN_PROGRESS' && (
          <div className="flex flex-col gap-4">
            {/* ĐỐI CHIẾU SONG SONG ẢNH A VÀ ẢNH B KHI ĐANG TÁI THI CÔNG (REWORK) */}
            {incident.resolution?.proofImageUrl && (
              <div className="flex flex-col gap-3 p-4 rounded-lg bg-rose-50/50 border border-rose-200 shadow-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-rose-800 font-semibold text-xs uppercase tracking-wide">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <span>Sửa lại: So sánh ảnh ban đầu và lần sửa trước</span>
                  </div>
                  {Boolean(incident.reworkCount && incident.reworkCount > 0) && (
                    <span className="text-[11px] font-mono text-rose-700 font-medium bg-rose-100 px-2 py-0.5 rounded border border-rose-200">
                      Sửa lại lần #{incident.reworkCount}
                    </span>
                  )}
                </div>

                {/* Khung 2 ảnh song song Side-by-Side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* Cột 1: Ảnh A - Người dân chụp ban đầu kèm Bounding Box AI */}
                  <div className="flex flex-col gap-2 p-3 rounded-md bg-white border border-slate-200">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-[10px]">A</span>
                        Ảnh ban đầu (Người dân gửi)
                      </span>
                      {incident.aiDetection?.confidence ? (
                        <span className="text-[10px] font-mono text-blue-700 font-medium bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                          AI: {(incident.aiDetection.confidence * 100).toFixed(0)}%
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-500">Hiện trạng gốc</span>
                      )}
                    </div>

                    <div className="relative rounded overflow-hidden border border-slate-200 bg-slate-100 aspect-video">
                      <ImageCanvasWithBBox
                        imageUrl={incident.imageUrl}
                        aiDetection={incident.aiDetection}
                        className="w-full h-full"
                      />
                    </div>
                    <span className="text-[11px] text-slate-500 italic">
                      Vùng hư hỏng ban đầu do AI khoanh vùng.
                    </span>
                  </div>

                  {/* Cột 2: Ảnh B - Ảnh thợ đã sửa nhưng bị bắt lỗi */}
                  <div className="flex flex-col gap-2 p-3 rounded-md bg-white border border-rose-200">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-rose-800 flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-[10px]">B</span>
                        Ảnh lần sửa trước (Chưa đạt)
                      </span>
                      <span className="text-[10px] font-mono text-rose-700 font-medium bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                        CẦN SỬA THÊM
                      </span>
                    </div>

                    <div className="relative rounded overflow-hidden border border-rose-200 bg-slate-100 aspect-video">
                      <ImageCanvasWithBBox
                        imageUrl={incident.resolution.proofImageUrl}
                        aiDetection={{
                          className: 'DEFECT_REMAINS',
                          confidence: Number(incident.resolution.aiVerificationConfidence) || 0.85,
                          bboxX: 0,
                          bboxY: 0,
                          bboxWidth: 0,
                          bboxHeight: 0,
                          inferenceMs: 0,
                          boxes: incident.resolution.verificationBoxes || (incident.resolution.aiVerificationDetectionsJson ? JSON.parse(incident.resolution.aiVerificationDetectionsJson) : [])
                        }}
                        className="w-full h-full"
                      />
                    </div>
                    <span className="text-[11px] text-rose-700 font-medium">
                      {incident.resolution.aiVerificationNotes || 'Các khung màu đánh dấu chỗ hư hỏng còn sót lại cần sửa nốt.'}
                    </span>
                  </div>
                </div>

                {/* Lời chỉ đạo của Admin */}
                {incident.reworkReason && (
                  <div className="p-2.5 rounded-md bg-rose-100/60 border border-rose-200 text-rose-900 text-xs leading-relaxed">
                    <strong>Yêu cầu sửa lại từ quản trị viên:</strong> "{incident.reworkReason}"
                  </div>
                )}
              </div>
            )}

            {/* FORM HOẶC THẺ TIẾN ĐỘ TÙY THEO VAI TRÒ */}
            {user?.role === 'ROLE_STAFF' ? (
              <form onSubmit={handleResolveSubmit} className="flex flex-col gap-3.5 bg-blue-50/50 p-4 rounded-lg border border-blue-200">
                <div className="font-semibold text-xs text-blue-900 flex items-center gap-2">
                  <Hammer className="w-4 h-4 text-blue-700" />
                  <span>
                    {incident.reworkCount && incident.reworkCount > 0
                      ? `Gửi ảnh mới sau khi đã sửa lại (Lần ${incident.reworkCount + 1})`
                      : 'Gửi ảnh sau khi sửa xong'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Ảnh chụp sau khi hoàn tất sửa chữa</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setProofFile(e.target.files ? e.target.files[0] : null)}
                      className="w-full text-xs text-slate-700 file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-300 file:text-xs file:bg-white file:text-slate-700 hover:file:bg-slate-50"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Ghi chú vật liệu & cách đã sửa</label>
                    <input
                      type="text"
                      value={proofNotes}
                      onChange={(e) => setProofNotes(e.target.value)}
                      placeholder="Ví dụ: Đã trám phẳng bằng bê tông nhựa nguội, lu lèn chặt..."
                      className="w-full px-3 py-1.5 text-xs rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="self-end px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-xs flex items-center gap-1.5 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Gửi kết quả sửa chữa</span>
                </button>
              </form>
            ) : (
              <div className="flex flex-col gap-2.5 bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-600"></div>
                    <span className="font-semibold text-xs text-slate-900">
                      Đội kỹ thuật đang sửa chữa tại hiện trường
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded">
                    Phụ trách: {incident.assignment?.assignedToStaffName || incident.resolution?.staffName || 'Đội kỹ thuật'}
                  </span>
                </div>

                {incident.reworkReason && (
                  <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                    <strong>Đang sửa lại theo yêu cầu:</strong> "{incident.reworkReason}"
                    {Boolean(incident.reworkCount && incident.reworkCount > 0) && (
                      <span className="ml-2 font-mono text-[10px] font-medium px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 border border-rose-200">
                        Lần {incident.reworkCount}
                      </span>
                    )}
                  </div>
                )}

                <p className="text-xs text-slate-600 leading-relaxed">
                  Kỹ thuật viên đang sửa chữa tại hiện trường. Sau khi xong, ảnh kết quả mới sẽ được tải lên để mọi người kiểm tra lại.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Người dân (Citizen) & Quản trị viên đối chiếu ảnh Trước/Sau & Đóng sự cố hoặc Khiếu nại */}
        {['PENDING_INSPECTION', 'PENDING_ACCEPTANCE', 'RESOLVED'].includes(incident.status) && incident.resolution && (
          <div className="flex flex-col gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
            {incident.status === 'PENDING_INSPECTION' && (
              <div className="p-3.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-950 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-semibold text-xs uppercase tracking-wide text-purple-800">
                    Đang chờ quản trị viên kiểm tra kết quả
                  </div>
                  <p className="text-xs text-purple-900 mt-1">
                    Kỹ thuật viên đã gửi ảnh sau khi sửa xong và hệ thống đã kiểm tra sơ bộ bên dưới. Quản trị viên hãy xem và xác nhận đạt hay cần sửa thêm nhé.
                  </p>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                So sánh ảnh Trước & Sau khi sửa
              </span>
              <span className="text-xs font-mono text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded">
                Kỹ thuật viên: {incident.resolution?.staffName || 'Đội kỹ thuật'}
              </span>
            </div>

            {/* Thông báo cờ tranh chấp nếu đang có khiếu nại */}
            {incident.flag === 'DISPUTED' && (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-950 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-semibold text-xs uppercase tracking-wide text-rose-800">
                    Người dân phản hồi kết quả chưa đạt
                  </div>
                  <p className="text-xs text-rose-900 mt-1">
                    <strong>Nội dung:</strong> "{incident.reworkReason || 'Mặt đường chưa được sửa triệt để.'}"
                  </p>
                  <div className="text-[11px] text-slate-600 mt-0.5 italic">
                    Đội điều phối đang xem xét để yêu cầu sửa lại nếu cần.
                  </div>
                </div>
              </div>
            )}

            {/* Thẻ Kết QuẢ Kiểm Định Chất Lượng AI (AI Quality Verification) */}
            {incident.resolution?.aiVerificationStatus && (() => {
              const isAiClean = incident.resolution.aiVerificationStatus === 'AI_VERIFIED_CLEAN' || incident.resolution.aiVerificationStatus === 'VERIFIED_CLEAN';
              return (
              <div
                className={`p-3.5 rounded-lg border flex items-start gap-2.5 transition-colors ${
                  isAiClean
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                {isAiClean ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-xs">
                      {isAiClean
                        ? 'Kiểm tra ảnh bằng AI: Mặt đường đã sửa đạt yêu cầu'
                        : 'Kiểm tra ảnh bằng AI: Có thể vẫn còn hư hỏng sót lại'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {incident.resolution.aiVerificationNotes ||
                      (isAiClean
                        ? 'Mặt đường sau khi sửa đã phẳng phiu, không còn hố sụt hay vết nứt.'
                        : 'Hệ thống nhận thấy vẫn còn vết nứt hoặc chỗ lún trên ảnh chụp sau sửa chữa.')}
                  </p>

                  {/* Nút bật/tắt hiển thị khung lỗi AI */}
                  {incident.resolution.aiVerificationStatus === 'AI_WARNING_DEFECT_REMAINS' && (
                    <button
                      type="button"
                      onClick={() => setShowDefectBoxes(!showDefectBoxes)}
                      className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-medium border border-amber-200 transition-colors"
                    >
                      {showDefectBoxes ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showDefectBoxes ? 'Ẩn khung đánh dấu' : 'Xem vị trí nghi còn lỗi'}</span>
                    </button>
                  )}
                </div>
              </div>
              );
            })()}

            {/* Hiển thị lớp phủ Bounding Box AI hoặc Khung thanh trượt Before & After */}
            {showDefectBoxes && incident.resolution?.proofImageUrl ? (
              <div className="flex flex-col gap-2">
                <div className="text-xs font-mono text-slate-600 flex items-center justify-between">
                  <span className="font-semibold text-amber-700">Vị trí cần kiểm tra lại:</span>
                  <span>Hệ thống nhận diện tự động</span>
                </div>
                <ImageCanvasWithBBox
                  imageUrl={incident.resolution.proofImageUrl}
                  aiDetection={{
                    className: 'DEFECT_REMAINS',
                    confidence: Number(incident.resolution.aiVerificationConfidence) || 0.85,
                    bboxX: 0,
                    bboxY: 0,
                    bboxWidth: 0,
                    bboxHeight: 0,
                    inferenceMs: 0,
                    boxes: incident.resolution.verificationBoxes || (incident.resolution.aiVerificationDetectionsJson ? JSON.parse(incident.resolution.aiVerificationDetectionsJson) : [])
                  }}
                  className="min-h-[400px] w-full rounded-md border border-slate-200 overflow-hidden"
                />
              </div>
            ) : incident.resolution?.proofImageUrl ? (
              <BeforeAfterSlider
                beforeImageUrl={incident.imageUrl}
                afterImageUrl={incident.resolution.proofImageUrl}
                className="min-h-[420px] w-full"
              />
            ) : (
              <div className="min-h-[220px] w-full rounded-md border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
                <Clock className="w-8 h-8 text-slate-400 mb-2" />
                <span className="text-xs font-semibold text-slate-700">Chưa có ảnh sau khi sửa xong</span>
                <span className="text-[11px] text-slate-500 mt-1 max-w-sm">
                  Đang chờ kỹ thuật viên sửa xong và tải ảnh kết quả lên.
                </span>
              </div>
            )}

            {renderActualMaterialsBlock()}

            {/* PHÂN QUYỀN VÀ THẨM QUYỀN ĐÁNH GIÁ NGHIỆM THU (RESOLVED) */}

            {/* 1. NẾU LÀ KỸ THUẬT VIÊN (STAFF) - KHÔNG ĐƯỢC TỰ ĐÁNH GIÁ SẢN PHẨM CỦA MÌNH */}
            {user?.role === 'ROLE_STAFF' ? (
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 flex items-start gap-3 shadow-xs">
                <div className="p-2 rounded-md bg-blue-50 text-blue-600 shrink-0 mt-0.5 border border-blue-100">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="flex-1 text-xs">
                  <div className="font-semibold text-slate-900 text-sm mb-1 flex items-center gap-2">
                    <span>Đã sửa xong, chờ nghiệm thu</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-medium border border-slate-200">Kỹ thuật viên</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Công việc sửa chữa đã hoàn tất. Để bảo đảm khách quan, kỹ thuật viên sẽ không tự đánh giá kết quả của mình.
                  </p>
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>Hồ sơ đang chờ người báo cáo (<b>{incident.reporterName || 'Người dân'}</b>) hoặc quản trị viên kiểm tra và xác nhận kết quả nhé.</span>
                  </div>
                </div>
              </div>
            ) : (user?.role === 'ROLE_ADMIN' || (user?.role === 'ROLE_CITIZEN' && incident.citizenId === user?.id)) ? (
              /* 2. NẾU LÀ QUẢN TRỊ VIÊN HOẶC CHÍNH CÔNG DÂN TẠO BÁO CÁO */
              <div className="flex flex-col gap-3">
                {user?.role === 'ROLE_ADMIN' ? (
                  /* BẢNG THẨM ĐỊNH NGHIỆM THU ĐIỀU PHỐI (ADMIN REVIEW PANEL) */
                  <div className="p-4 rounded-lg bg-white border border-slate-200 flex flex-col gap-3.5 shadow-xs">
                    {/* Header */}
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-blue-600" />
                        <span className="font-semibold text-xs text-slate-900">Kiểm tra & xác nhận kết quả</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Quản trị viên
                      </span>
                    </div>

                    {/* Bộ chuyển đổi quyết định trực quan (Segmented Toggle) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-md border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setAdminDecision('APPROVE')}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded text-xs transition-colors ${
                          adminDecision === 'APPROVE'
                            ? 'bg-white text-slate-900 font-semibold shadow-xs border border-slate-200'
                            : 'text-slate-600 hover:text-slate-900 font-medium'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>1. Đạt yêu cầu & đóng hồ sơ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminDecision('REWORK')}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded text-xs transition-colors ${
                          adminDecision === 'REWORK'
                            ? 'bg-white text-rose-700 font-semibold shadow-xs border border-rose-200'
                            : 'text-slate-600 hover:text-rose-700 font-medium'
                        }`}
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                        <span>2. Chưa đạt - Yêu cầu sửa lại</span>
                      </button>
                    </div>

                    {/* Nội dung form theo quyết định */}
                    {adminDecision === 'APPROVE' ? (
                      /* KỊCH BẢN 1: DUYỆT ĐẠT CHUẨN & ĐÓNG PHIẾU */
                      <form onSubmit={handleCloseSubmit} className="flex flex-col gap-3 pt-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-slate-700">Đánh giá chất lượng sửa chữa:</span>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              type="button"
                              key={star}
                              onClick={() => setRating(star)}
                              className={`p-0.5 transition-transform hover:scale-110 ${rating >= star ? 'text-amber-500' : 'text-slate-300'}`}
                            >
                              <Star className="w-4 h-4 fill-current" />
                            </button>
                          ))}
                          <span className="text-xs font-mono font-medium ml-1 text-amber-600">({rating} sao)</span>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Ghi chú kiểm tra:
                          </label>
                          <textarea
                            rows={2}
                            value={feedbackComments}
                            onChange={(e) => setFeedbackComments(e.target.value)}
                            placeholder="Nhập nhận xét của bạn (nếu có)..."
                            className="w-full px-3 py-2 text-xs rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                        </div>

                        <div className="flex items-center justify-between flex-wrap gap-3 pt-2 border-t border-slate-100">
                          <span className="text-xs text-slate-500 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            Mặt đường đã được sửa phẳng đẹp và an toàn.
                          </span>
                          <div className="flex items-center gap-2">
                            {incident.status === 'PENDING_INSPECTION' && (
                              <button
                                type="button"
                                onClick={handleApproveInspection}
                                className="px-3 py-2 rounded-md bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs shadow-xs flex items-center gap-1.5 transition-colors"
                              >
                                <ShieldCheck className="w-4 h-4" />
                                <span>Xác nhận đạt</span>
                              </button>
                            )}
                            <button
                              type="submit"
                              className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-xs flex items-center gap-1.5 transition-colors shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Xác nhận & đóng hồ sơ</span>
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      /* KỊCH BẢN 2: BÁC BỎ & YÊU CẦU THI CÔNG LẠI */
                      <div className="flex flex-col gap-3 pt-1">
                        <div className="text-xs text-rose-800 bg-rose-50 p-2.5 rounded-md border border-rose-200 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <span>
                            Sự cố sẽ chuyển lại về trạng thái <b>Đang thi công</b> để kỹ thuật viên sửa lại các chỗ chưa đạt.
                          </span>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-xs font-medium text-slate-700">
                              Nội dung cần kỹ thuật viên sửa lại: *
                            </label>
                            <span className={`text-[10px] font-mono ${reworkInstructions.trim().length >= 10 ? 'text-emerald-600 font-semibold' : 'text-rose-500'}`}>
                              {reworkInstructions.trim().length}/10 ký tự tối thiểu
                            </span>
                          </div>
                          <textarea
                            rows={2}
                            value={reworkInstructions}
                            onChange={(e) => setReworkInstructions(e.target.value)}
                            placeholder="Mô tả cụ thể các điểm chưa đạt cần xử lý lại dứt điểm..."
                            className={`w-full px-3 py-2 text-xs rounded-md bg-white border text-slate-900 focus:outline-none ${
                              reworkInstructions.trim().length > 0 && reworkInstructions.trim().length < 10
                                ? 'border-rose-400 focus:border-rose-500'
                                : 'border-slate-300 focus:border-blue-600'
                            }`}
                          />
                        </div>

                        <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={isSubmittingRework}
                            onClick={handleReworkSubmit}
                            className="px-4 py-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <RotateCcw className="w-4 h-4" />
                            <span>{isSubmittingRework ? 'Đang gửi...' : 'Yêu cầu thi công lại'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {user?.role === 'ROLE_ADMIN' && incident.status === 'DISPUTED' && (
                      <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 flex flex-col gap-3 mt-2">
                        <div className="text-xs font-semibold text-amber-900">
                          Giải quyết khiếu nại của người dân (Trạng thái: Đang khiếu nại)
                        </div>
                        {incident.reworkReason && (
                          <div className="text-xs text-amber-800 bg-white/80 rounded px-3 py-2 border border-amber-200">
                            Lý do khiếu nại: {incident.reworkReason}
                          </div>
                        )}
                        <textarea
                          rows={2}
                          value={reworkInstructions}
                          onChange={(e) => setReworkInstructions(e.target.value)}
                          placeholder="Ghi chú quyết định xử lý khiếu nại cho đội thi công / người dân..."
                          className="w-full px-3 py-2 text-xs rounded-md bg-white border border-amber-300 text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await incidentApi.resolveDispute(incident.id, {
                                  decision: 'DISMISS',
                                  note: reworkInstructions || 'Bác bỏ khiếu nại, giữ nguyên kết quả nghiệm thu',
                                });
                                toast.success('Đã bác bỏ khiếu nại và đóng lại hồ sơ.', 'Đã xử lý');
                                setIncident(res.data);
                              } catch (err: any) {
                                toast.error(getApiErrorMessage(err, 'Không thể xử lý khiếu nại'));
                              }
                            }}
                            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium"
                          >
                            Bác bỏ & Đóng hồ sơ
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await incidentApi.resolveDispute(incident.id, {
                                  decision: 'REOPEN',
                                  note: reworkInstructions || 'Chấp nhận khiếu nại, yêu cầu đội thi công khắc phục lại',
                                });
                                toast.success('Đã chấp nhận khiếu nại và chuyển sang Yêu cầu làm lại.', 'Mở lại thi công');
                                setIncident(res.data);
                              } catch (err: any) {
                                toast.error(getApiErrorMessage(err, 'Không thể mở lại thi công'));
                              }
                            }}
                            className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
                          >
                            Chấp nhận & Mở lại thi công
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* KHU VỰC ĐÁNH GIÁ & KHIẾU NẠI CỦA CÔNG DÂN TẠO PHẢN ÁNH */
                  <form onSubmit={handleCloseSubmit} className="flex flex-col gap-3 pt-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-700">Đánh giá chất lượng sửa chữa:</span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            type="button"
                            key={star}
                            onClick={() => setRating(star)}
                            className={`p-0.5 transition-transform hover:scale-110 ${rating >= star ? 'text-amber-500' : 'text-slate-300'}`}
                          >
                            <Star className="w-4 h-4 fill-current" />
                          </button>
                        ))}
                        <span className="text-xs font-mono font-medium ml-1 text-amber-600">({rating} sao)</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {rating <= 3 || incident.resolution?.aiVerificationStatus === 'AI_WARNING_DEFECT_REMAINS'
                          ? 'Lý do bạn thấy chưa đạt:'
                          : 'Nhận xét của bạn:'}
                      </label>
                      <textarea
                        rows={2}
                        value={feedbackComments}
                        onChange={(e) => {
                          setFeedbackComments(e.target.value);
                          setDisputeReason(e.target.value);
                        }}
                        placeholder={
                          rating <= 3 || incident.resolution?.aiVerificationStatus === 'AI_WARNING_DEFECT_REMAINS'
                            ? 'Mô tả ngắn gọn chỗ chưa ổn (vẫn còn ổ gà, đọng nước, mặt đường gồ ghề...)'
                            : 'Chia sẻ cảm nhận của bạn về kết quả sửa chữa...'
                        }
                        className="w-full px-3 py-2 text-xs rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    {/* Nút hành động cho công dân */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      {rating <= 3 || incident.resolution?.aiVerificationStatus === 'AI_WARNING_DEFECT_REMAINS' ? (
                        <>
                          <div className="text-xs text-amber-700 flex items-center gap-1.5 font-medium">
                            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                            <span>Nếu thấy sửa chưa đạt, bạn có thể gửi phản hồi để đội kỹ thuật kiểm tra và xử lý lại nhé.</span>
                          </div>
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <button
                              type="button"
                              disabled={isSubmittingDispute}
                              onClick={handleDisputeSubmit}
                              className="px-4 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                            >
                              <AlertTriangle className="w-4 h-4" />
                              <span>{isSubmittingDispute ? 'Đang gửi...' : 'Chưa đạt - Yêu cầu sửa lại'}</span>
                            </button>
                            <button
                              type="submit"
                              className="px-3.5 py-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition-colors border border-slate-300"
                            >
                              Vẫn đồng ý đóng hồ sơ
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-xs text-emerald-700 flex items-center gap-1.5 font-medium">
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                            <span>Mặt đường đã sửa xong. Bạn có thể đóng hồ sơ và gửi đánh giá ngay bên dưới.</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {incident.status === 'RESOLVED' && (
                              <button
                                type="button"
                                onClick={() => handleCloseSubmit()}
                                className="px-3.5 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-xs transition-colors"
                              >
                                Đóng hồ sơ hoàn tất
                              </button>
                            )}
                            {incident.status === 'CLOSED' && (
                              <button
                                type="button"
                                onClick={handleFeedbackSubmit}
                                className="px-3.5 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs shadow-xs transition-colors"
                              >
                                Gửi đánh giá
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </form>
                )}
              </div>
            ) : (
              /* 3. NẾU CHƯA ĐĂNG NHẬP HOẶC LÀ CÔNG DÂN KHÁC */
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <div className="flex-1 text-xs text-slate-600">
                  {!isAuthenticated ? (
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span>Hãy đăng nhập bằng tài khoản của người đã báo cáo (<b>{incident.reporterName || 'Người dân'}</b>) hoặc quản trị viên để đánh giá và đóng hồ sơ nhé.</span>
                      <button
                        type="button"
                        onClick={() => setIsAuthModalOpen(true)}
                        className="px-3 py-1.5 rounded-md bg-blue-600 text-white font-medium text-xs hover:bg-blue-700 transition-colors shadow-xs"
                      >
                        Đăng nhập
                      </button>
                    </div>
                  ) : (
                    <span>Phản ánh này do <b>{incident.reporterName || 'Người dân'}</b> gửi lên. Chỉ người gửi phản ánh hoặc quản trị viên mới có thể đánh giá và đóng hồ sơ nhé.</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Đã đóng phiếu hoàn tất */}
        {incident.status === 'CLOSED' && (
          <div className="flex flex-col gap-4 bg-gradient-to-b from-emerald-50/20 via-white to-white p-5 rounded-lg border border-emerald-200/80 shadow-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-semibold text-xs text-emerald-950 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                So sánh ảnh Trước & Sau khi sửa (Đã hoàn thành)
              </span>
              <div className="flex items-center gap-2">
                {incident.resolution?.staffName && (
                  <span className="text-xs font-mono text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded">
                    Kỹ thuật viên: {incident.resolution.staffName}
                  </span>
                )}
                {Boolean(incident.reworkCount && incident.reworkCount > 0) && (
                  <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded">
                    Đã sửa lại qua {incident.reworkCount} lần
                  </span>
                )}
              </div>
            </div>

            {/* Thẻ Kết Quả Kiểm Định Chất Lượng AI (AI Quality Verification) */}
            {incident.resolution?.aiVerificationStatus && (() => {
              const isAiClean = incident.resolution.aiVerificationStatus === 'AI_VERIFIED_CLEAN' || incident.resolution.aiVerificationStatus === 'VERIFIED_CLEAN';
              return (
              <div
                className={`p-3.5 rounded-lg border flex items-start gap-2.5 transition-colors ${
                  isAiClean
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                {isAiClean ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-xs">
                      {isAiClean
                        ? 'Kiểm tra ảnh bằng AI: Mặt đường đã sửa phẳng đẹp'
                        : 'Kiểm tra ảnh bằng AI: Có thể vẫn còn hư hỏng sót lại'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {incident.resolution.aiVerificationNotes ||
                      (isAiClean
                        ? 'Mặt đường sau khi sửa đã phẳng phiu, không còn hố sụt hay vết nứt.'
                        : 'Hệ thống nhận thấy vẫn còn vết nứt hoặc chỗ lún trên ảnh chụp sau sửa chữa.')}
                  </p>
                </div>
              </div>
              );
            })()}

            {incident.resolution?.proofImageUrl ? (
              <BeforeAfterSlider
                beforeImageUrl={incident.imageUrl}
                afterImageUrl={incident.resolution.proofImageUrl}
                className="min-h-[420px] w-full"
              />
            ) : (
              <div className="h-64 w-full rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center p-4">
                <img src={incident.imageUrl} alt="Hiện trường sự cố" className="max-h-full rounded object-contain" />
              </div>
            )}

            {renderActualMaterialsBlock()}

            <div className="p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200">
              <div className="font-semibold text-xs text-emerald-950 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Sự cố đã được sửa xong và đóng hồ sơ
              </div>
              <div className="text-xs text-slate-600 mt-1 flex items-center gap-2 flex-wrap">
                <span className="font-medium text-slate-700">Đánh giá của người dân:</span>
                <div className="inline-flex items-center text-amber-500">
                  {Array.from({ length: incident.feedback?.rating || 5 }).map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                <span className="italic text-slate-600">"{incident.feedback?.comments || 'Mặt đường hoàn trả êm thuận, an toàn.'}"</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 1. Modal Giao Khảo Sát Hiện Trường */}
      {isAssignInspectionOpen && incident && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center">
                  <Compass className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Giao nhiệm vụ khảo sát hiện trường</h3>
                  <span className="font-mono text-xs text-blue-700 font-medium">{incident.ticketCode}</span>
                </div>
              </div>
              <button
                onClick={() => setIsAssignInspectionOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const candidateTeams = getSortedTeamsForSelection(
                teams.filter((t) => t.teamType === 'INSPECTION' || t.teamType === 'EMERGENCY').length > 0
                  ? teams.filter((t) => t.teamType === 'INSPECTION' || t.teamType === 'EMERGENCY')
                  : teams,
                incident
              );
              const currentTeam = teams.find((t) => t.id === inspectionTeamId) || candidateTeams[0];
              const isZoneMatch = currentTeam ? checkZoneMatch(incident.address, currentTeam.zoneName, currentTeam.corridor, currentTeam.baseAddress).isMatch : false;
              const isBusy = (currentTeam?.activeTaskCount || 0) > 0;

              return (
                <form onSubmit={handleAssignInspectionSubmit} className="flex flex-col gap-3.5 text-xs overflow-y-auto pr-1 -mr-1">
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-slate-900 text-sm">{incident.title}</span>
                    <span className="text-slate-600 line-clamp-1">📍 {incident.address || 'Không rõ địa chỉ'}</span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block font-semibold text-slate-800 text-xs">Chọn tổ khảo sát *</label>
                      <span className="text-xs text-blue-700 font-medium bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">{candidateTeams.length} tổ đội phù hợp</span>
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1 border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
                      {candidateTeams.map((team, idx) => {
                        const isSelected = inspectionTeamId === team.id;
                        const { distKm, etaMinutes, zoneResult, isDrivingRoute, score } = getTeamDistanceAndEta(team, incident);
                        const teamAvailable = (team.activeTaskCount || 0) === 0;
                        const teamOverloaded = (team.activeTaskCount || 0) >= 3;
                        const isBest = idx === 0;
                        const isRunnerUp = idx === 1;

                        return (
                          <div
                            key={team.id}
                            onClick={() => setInspectionTeamId(team.id)}
                            className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                              isSelected
                                ? 'border-blue-600 bg-blue-50/90 shadow-sm ring-2 ring-blue-500'
                                : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50 shadow-2xs'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 mb-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isBest && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-full shadow-2xs">
                                    <Star className="w-3 h-3 text-amber-600 fill-amber-500" />
                                    🏆 Gợi ý số 1
                                  </span>
                                )}
                                {isRunnerUp && !isBest && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded-full">
                                    🥈 Gợi ý số 2
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full" title="Điểm phù hợp (trên 100)">
                                  🎯 {score} điểm
                                </span>
                                {zoneResult.isMatch ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                    <MapPin className="w-3 h-3 text-emerald-600" />
                                    Cùng địa bàn ({zoneResult.districtLabel})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                                    <Globe className="w-3 h-3 text-slate-500" />
                                    {zoneResult.districtLabel}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                                  <Navigation className="w-3 h-3 text-blue-600" />
                                  {isDrivingRoute ? '🚗 Đường bộ: ' : '📍 '}Cách {distKm} km (~{etaMinutes} phút)
                                </span>
                              </div>

                              <div className="shrink-0">
                                {teamAvailable ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Sẵn sàng
                                  </span>
                                ) : teamOverloaded ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                    Quá tải ({team.activeTaskCount} việc)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                    Đang làm ({team.activeTaskCount} việc)
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="font-bold text-sm text-slate-900 leading-snug">
                              {team.name}
                            </div>

                            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 gap-3">
                              <span className="truncate flex-1" title={team.baseAddress || team.zoneName}>
                                📍 Trụ sở: <span className="text-slate-700 font-medium">{team.baseAddress || team.zoneName || 'Hà Nội'}</span>
                              </span>
                              <span className="shrink-0 text-slate-600 font-medium">
                                👤 {team.leaderName || 'Chưa có tổ trưởng'} ({team.members?.length || 0} thành viên)
                              </span>
                            </div>

                            {team.currentActiveIncidentTicket && (
                              <div className="mt-2 text-[11px] text-amber-900 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Đang xử lý: <strong className="font-mono">{team.currentActiveIncidentTicket}</strong> ({team.currentActiveIncidentTitle || 'Nhiệm vụ trước'})</span>
                              </div>
                            )}

                            {isSelected && (
                              <div className="mt-2 pt-2 border-t border-blue-200/60 flex items-center justify-between text-[11px] text-blue-800">
                                <span className="flex items-center gap-1 font-medium">
                                  <Car className="w-3.5 h-3.5 text-blue-600" />
                                  Lộ trình: <strong>{distKm} km</strong> qua mạng lưới giao thông Hà Nội
                                </span>
                                {isDrivingRoute && (
                                  <span className="text-[10px] bg-blue-100 text-blue-800 font-semibold px-2 py-0.5 rounded-full border border-blue-200">
                                    Đường đi thực tế
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cảnh báo trạng thái & địa bàn */}
                  {isBusy && currentTeam && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5 text-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Lưu ý: Tổ đội đang có {currentTeam.activeTaskCount} nhiệm vụ</div>
                        <div className="text-slate-700 mt-0.5">
                          Bạn vẫn có thể giao việc cho đội này. Sự cố sẽ được xếp vào <strong>danh sách chờ</strong> của đội để làm tiếp theo.
                        </div>
                      </div>
                    </div>
                  )}

                  {!isZoneMatch && currentTeam && (
                    <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 flex items-start gap-2.5 text-xs">
                      <Globe className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Giao đội ở khu vực khác</div>
                        <div className="text-blue-800 mt-0.5">
                          Đội này phụ trách <strong>{currentTeam.zoneName || 'Khu vực khác'}</strong>, trong khi sự cố ở <strong>{incident.address}</strong>.
                        </div>
                      </div>
                    </div>
                  )}

                  {(() => {
                    const selectedRouteInfo = currentTeam ? getTeamDistanceAndEta(currentTeam, incident) : null;
                    if (!selectedRouteInfo) return null;
                    return (
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => setShowRouteMapInspection(!showRouteMapInspection)}
                          className="text-xs text-blue-600 hover:text-blue-800 font-medium inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg border border-blue-200 hover:bg-blue-50/50 transition-colors cursor-pointer w-fit"
                        >
                          <MapPin className="w-3.5 h-3.5 text-blue-600" />
                          {showRouteMapInspection ? 'Ẩn bản đồ đường đi' : '🗺️ Xem đường đi trên bản đồ'}
                        </button>

                        {showRouteMapInspection && (
                          <div className="rounded-xl overflow-hidden border border-blue-200 shadow-xs">
                            <div className="bg-blue-50 px-3 py-1.5 text-xs text-blue-900 font-medium flex items-center justify-between border-b border-blue-200">
                              <span>🗺️ Đường đi từ trụ sở đến hiện trường ({selectedRouteInfo.distKm} km)</span>
                              <span className="text-[11px] text-blue-700">~{selectedRouteInfo.etaMinutes} phút di chuyển</span>
                            </div>
                            <div className="h-44 w-full">
                              <LeafletMap
                                latitude={selectedRouteInfo.incPos.lat}
                                longitude={selectedRouteInfo.incPos.lon}
                                popupTitle={incident.title}
                                routePolyline={selectedRouteInfo.polyline}
                                routeOrigin={{
                                  lat: selectedRouteInfo.teamPos.lat,
                                  lon: selectedRouteInfo.teamPos.lon,
                                  title: currentTeam?.name || 'Trụ sở đội',
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label className="block font-semibold mb-1 text-slate-700">Mức độ ưu tiên</label>
                      <select
                        value={inspectionPriority}
                        onChange={(e) => setInspectionPriority(e.target.value as Priority)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent cursor-pointer"
                      >
                        <option value="LOW">Thấp</option>
                        <option value="NORMAL">Bình thường</option>
                        <option value="HIGH">Cao</option>
                        <option value="CRITICAL">Khẩn cấp</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1 text-slate-700">Ghi chú cho tổ khảo sát</label>
                      <textarea
                        value={inspectionNotes}
                        onChange={(e) => setInspectionNotes(e.target.value)}
                        rows={2}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent leading-relaxed"
                        placeholder="Yêu cầu đo đạc chiều dài, rộng, sâu và đề xuất giải pháp cào bóc hay thảm bù..."
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setIsAssignInspectionOpen(false)}
                      className="px-4 py-2 rounded-lg text-slate-700 hover:bg-slate-100 border border-slate-300 transition-colors font-medium cursor-pointer"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingDispatch}
                      className="px-5 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>{isSubmittingDispatch ? 'Đang gửi...' : 'Xác nhận giao khảo sát'}</span>
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* 2. Modal Giao Thi Công Sửa Chữa */}
      {isAssignConstructionOpen && incident && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                  <HardHat className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Giao nhiệm vụ thi công sửa chữa</h3>
                  <span className="font-mono text-xs text-emerald-700 font-medium">{incident.ticketCode}</span>
                </div>
              </div>
              <button
                onClick={() => setIsAssignConstructionOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const candidateTeams = getSortedTeamsForSelection(
                teams.filter((t) => t.teamType === 'CONSTRUCTION' || t.teamType === 'EMERGENCY').length > 0
                  ? teams.filter((t) => t.teamType === 'CONSTRUCTION' || t.teamType === 'EMERGENCY')
                  : teams,
                incident
              );
              const currentTeam = teams.find((t) => t.id === constructionTeamId) || candidateTeams[0];
              const isZoneMatch = currentTeam ? checkZoneMatch(incident.address, currentTeam.zoneName, currentTeam.corridor, currentTeam.baseAddress).isMatch : false;
              const isBusy = (currentTeam?.activeTaskCount || 0) > 0;

              return (
                <form onSubmit={handleAssignConstructionSubmit} className="flex flex-col gap-3 text-xs overflow-y-auto pr-1 -mr-1">
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-slate-900 text-sm">{incident.title}</span>
                    <span className="text-slate-600 line-clamp-1">📍 {incident.address || 'Không rõ địa chỉ'}</span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block font-semibold text-slate-800 text-xs">Chọn tổ thi công *</label>
                      <span className="text-xs text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">{candidateTeams.length} tổ đội phù hợp</span>
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1 border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
                      {candidateTeams.map((team, idx) => {
                        const isSelected = constructionTeamId === team.id;
                        const { distKm, etaMinutes, zoneResult, isDrivingRoute, score } = getTeamDistanceAndEta(team, incident);
                        const teamAvailable = (team.activeTaskCount || 0) === 0;
                        const teamOverloaded = (team.activeTaskCount || 0) >= 3;
                        const isBest = idx === 0;
                        const isRunnerUp = idx === 1;

                        return (
                          <div
                            key={team.id}
                            onClick={() => setConstructionTeamId(team.id)}
                            className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-50/90 shadow-sm ring-2 ring-emerald-500'
                                : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50 shadow-2xs'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 mb-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isBest && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-full shadow-2xs">
                                    <Star className="w-3 h-3 text-amber-600 fill-amber-500" />
                                    🏆 Gợi ý số 1
                                  </span>
                                )}
                                {isRunnerUp && !isBest && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded-full">
                                    🥈 Gợi ý số 2
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full" title="Điểm phù hợp (trên 100)">
                                  🎯 {score} điểm
                                </span>
                                {zoneResult.isMatch ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                    <MapPin className="w-3 h-3 text-emerald-600" />
                                    Cùng địa bàn ({zoneResult.districtLabel})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                                    <Globe className="w-3 h-3 text-slate-500" />
                                    {zoneResult.districtLabel}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                  <Navigation className="w-3 h-3 text-emerald-600" />
                                  {isDrivingRoute ? '🚗 Đường bộ: ' : '📍 '}Cách {distKm} km (~{etaMinutes} phút)
                                </span>
                              </div>

                              <div className="shrink-0">
                                {teamAvailable ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Sẵn sàng
                                  </span>
                                ) : teamOverloaded ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                    Quá tải ({team.activeTaskCount} việc)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                    Đang làm ({team.activeTaskCount} việc)
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="font-bold text-sm text-slate-900 leading-snug">
                              {team.name}
                            </div>

                            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 gap-3">
                              <span className="truncate flex-1" title={team.baseAddress || team.zoneName}>
                                📍 Trụ sở: <span className="text-slate-700 font-medium">{team.baseAddress || team.zoneName || 'Hà Nội'}</span>
                              </span>
                              <span className="shrink-0 text-slate-600 font-medium">
                                👤 {team.leaderName || 'Chưa có tổ trưởng'} ({team.members?.length || 0} thành viên)
                              </span>
                            </div>

                            {team.currentActiveIncidentTicket && (
                              <div className="mt-2 text-[11px] text-amber-900 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Đang xử lý: <strong className="font-mono">{team.currentActiveIncidentTicket}</strong> ({team.currentActiveIncidentTitle || 'Nhiệm vụ trước'})</span>
                              </div>
                            )}

                            {isSelected && (
                              <div className="mt-2 pt-2 border-t border-emerald-200/60 flex items-center justify-between text-[11px] text-emerald-800">
                                <span className="flex items-center gap-1 font-medium">
                                  <Car className="w-3.5 h-3.5 text-emerald-600" />
                                  Lộ trình: <strong>{distKm} km</strong> qua mạng lưới giao thông Hà Nội
                                </span>
                                {isDrivingRoute && (
                                  <span className="text-[10px] bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded-full border border-emerald-200">
                                    Đường đi thực tế
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cảnh báo trạng thái & địa bàn */}
                  {isBusy && currentTeam && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5 text-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Lưu ý: Tổ đội đang bận ({currentTeam.activeTaskCount} nhiệm vụ)</div>
                        <div className="text-slate-700 mt-0.5">
                          Bạn vẫn có thể giao việc cho đội này. Sự cố sẽ được xếp vào <strong>danh sách chờ</strong> của đội để làm tiếp theo.
                        </div>
                      </div>
                    </div>
                  )}

                  {!isZoneMatch && currentTeam && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2.5 text-xs">
                      <Globe className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Giao đội ở khu vực khác</div>
                        <div className="text-emerald-800 mt-0.5">
                          Đội <strong>{currentTeam.name}</strong> phụ trách <strong>{currentTeam.zoneName || currentTeam.corridor || 'khu vực khác'}</strong>, trong khi sự cố ở <strong>{incident.address}</strong>.
                        </div>
                      </div>
                    </div>
                  )}

                  {(() => {
                    const selectedRouteInfo = currentTeam ? getTeamDistanceAndEta(currentTeam, incident) : null;
                    if (!selectedRouteInfo) return null;
                    return (
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => setShowRouteMapConstruction(!showRouteMapConstruction)}
                          className="text-xs text-emerald-600 hover:text-emerald-800 font-medium inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg border border-emerald-200 hover:bg-emerald-50/50 transition-colors cursor-pointer w-fit"
                        >
                          <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                          {showRouteMapConstruction ? 'Ẩn bản đồ đường đi' : '🗺️ Xem đường đi trên bản đồ'}
                        </button>

                        {showRouteMapConstruction && (
                          <div className="rounded-xl overflow-hidden border border-emerald-200 shadow-xs">
                            <div className="bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900 font-medium flex items-center justify-between border-b border-emerald-200">
                              <span>🗺️ Đường đi từ trụ sở đến hiện trường ({selectedRouteInfo.distKm} km)</span>
                              <span className="text-[11px] text-emerald-700">~{selectedRouteInfo.etaMinutes} phút di chuyển</span>
                            </div>
                            <div className="h-44 w-full">
                              <LeafletMap
                                latitude={selectedRouteInfo.incPos.lat}
                                longitude={selectedRouteInfo.incPos.lon}
                                popupTitle={incident.title}
                                routePolyline={selectedRouteInfo.polyline}
                                routeOrigin={{
                                  lat: selectedRouteInfo.teamPos.lat,
                                  lon: selectedRouteInfo.teamPos.lon,
                                  title: currentTeam?.name || 'Trụ sở đội',
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700">Mức độ ưu tiên</label>
                      <select
                        value={constructionPriority}
                        onChange={(e) => setConstructionPriority(e.target.value as Priority)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent cursor-pointer"
                      >
                        <option value="LOW">Thấp</option>
                        <option value="NORMAL">Bình thường</option>
                        <option value="HIGH">Cao</option>
                        <option value="CRITICAL">Khẩn cấp</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1 text-slate-700">Hạn hoàn thành dự kiến *</label>
                      <input
                        type="datetime-local"
                        value={plannedDeadline}
                        onChange={(e) => setPlannedDeadline(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Khối giải trình Fast-Track nếu bỏ qua khảo sát hiện trường */}
                  {!incident?.inspection && (
                    <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-300 text-xs flex flex-col gap-2 shadow-2xs">
                      <div className="flex items-center gap-2 text-amber-900 font-bold">
                        <Zap className="w-4 h-4 text-amber-600 fill-amber-500 shrink-0" />
                        <span>Xử lý nhanh (Bỏ qua bước khảo sát)</span>
                        <span className="ml-auto text-[10px] font-semibold bg-amber-200 text-amber-950 px-2 py-0.5 rounded-full border border-amber-300">
                          Cần ghi lý do
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Sự cố này chưa qua bước khảo sát. Bạn hãy ghi ngắn gọn lý do cần chuyển thẳng sang sửa chữa ngay (tối thiểu 10 ký tự) nhé.
                      </p>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-slate-800">
                            Lý do cần xử lý nhanh <span className="text-rose-600">*</span>
                          </label>
                          <span
                            className={`text-[11px] font-mono font-medium ${
                              fastTrackReason.trim().length >= 10 ? 'text-emerald-700 font-bold' : 'text-rose-600'
                            }`}
                          >
                            {fastTrackReason.trim().length} / 10 ký tự tối thiểu
                          </span>
                        </div>
                        <textarea
                          rows={2}
                          required
                          value={fastTrackReason}
                          onChange={(e) => setFastTrackReason(e.target.value)}
                          placeholder="Ví dụ: Sự cố khẩn cấp trên tuyến huyết mạch tốc độ cao, có nguy cơ xảy ra tai nạn nghiêm trọng cần điều động thi công khắc phục ngay..."
                          className="w-full px-3 py-2 rounded-lg bg-white border border-amber-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700">Phương án thi công sửa chữa * (Tối thiểu 10 ký tự)</label>
                    <textarea
                      value={workPlan}
                      onChange={(e) => setWorkPlan(e.target.value)}
                      rows={2}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent leading-relaxed"
                      placeholder="Ghi rõ biện pháp thi công, cào bóc, tưới nhũ tương, thảm bù BTN C12.5..."
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700">Yêu cầu an toàn & phân luồng giao thông</label>
                    <textarea
                      value={safetyNotes}
                      onChange={(e) => setSafetyNotes(e.target.value)}
                      rows={2}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent leading-relaxed"
                      placeholder="Đặt cọc tiêu chóp nón, biển báo công trường, người điều tiết giao thông..."
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setIsAssignConstructionOpen(false)}
                      className="px-4 py-2 rounded-lg text-slate-700 hover:bg-slate-100 border border-slate-300 transition-colors font-medium cursor-pointer"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingDispatch}
                      className="px-5 py-2 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      <HardHat className="w-4 h-4" />
                      <span>{isSubmittingDispatch ? 'Đang gửi...' : 'Xác nhận giao thi công'}</span>
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* 3. Modal Từ Chối Tiếp Nhận */}
      {isRejectOpen && incident && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-lg border border-slate-200 shadow-xl p-6 flex flex-col gap-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-md bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
                  <X className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-rose-700">Từ chối tiếp nhận phản ánh</h3>
                  <span className="font-mono text-xs text-slate-500">{incident.ticketCode}</span>
                </div>
              </div>
              <button
                onClick={() => setIsRejectOpen(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRejectSubmit} className="flex flex-col gap-3.5 text-xs">
              <div className="p-3 bg-rose-50/60 rounded-md border border-rose-200 text-rose-900 text-xs">
                Lý do từ chối sẽ được gửi trực tiếp tới người đã báo cáo để họ nắm thông tin.
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">Lý do từ chối cụ thể * (Tối thiểu 10 ký tự)</label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={3}
                  required
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent leading-relaxed"
                  placeholder="Ví dụ: Ảnh chụp quá mờ không xác định được hiện trường, hoặc vị trí thuộc đường nội bộ dân cư không thuộc quyền quản lý..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsRejectOpen(false)}
                  className="px-3.5 py-1.5 rounded-md text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors font-medium cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDispatch}
                  className="px-4 py-1.5 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-700 transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isSubmittingDispatch ? 'Đang từ chối...' : 'Xác nhận từ chối'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal Admin Yêu Cầu Khảo Sát Lại / Bổ Sung Số Liệu */}
      {isRejectInspectionOpen && incident && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-lg w-full p-5 shadow-xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-amber-700">
                <RotateCcw className="w-4 h-4" />
                <h3 className="font-semibold text-sm">Yêu cầu khảo sát lại / Bổ sung phương án</h3>
              </div>
              <button
                onClick={() => setIsRejectInspectionOpen(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRejectInspectionSubmit} className="flex flex-col gap-3.5 text-xs">
              <div className="p-3 bg-amber-50 rounded-md border border-amber-200 text-amber-900 text-xs">
                Yêu cầu này sẽ được gửi thông báo tới tổ khảo sát để đội kiểm tra lại và cập nhật số liệu.
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">Nội dung cần khảo sát lại * (Tối thiểu 10 ký tự)</label>
                <textarea
                  value={inspectionRevisionReason}
                  onChange={(e) => setInspectionRevisionReason(e.target.value)}
                  rows={3}
                  required
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent leading-relaxed"
                  placeholder="Ví dụ: Kích thước đo chưa tính phần sụt lún phụ cận, yêu cầu đo lại độ sâu và chuyển phương án sang thảm bê tông nhựa C12.5..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsRejectInspectionOpen(false)}
                  className="px-3.5 py-1.5 rounded-md text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors font-medium cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDispatch}
                  className="px-4 py-1.5 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isSubmittingDispatch ? 'Đang gửi...' : 'Gửi yêu cầu khảo sát lại'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Modal Báo Cáo Chậm Tiến Độ (Dành cho Kỹ thuật viên khi Overdue) */}
      {isDelayModalOpen && incident && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-lg w-full p-5 shadow-xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-rose-700">
                <Clock className="w-4 h-4" />
                <h3 className="font-semibold text-sm">Báo cáo lý do chậm tiến độ thi công</h3>
              </div>
              <button
                onClick={() => setIsDelayModalOpen(false)}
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
                  value={delayReasonInput}
                  onChange={(e) => setDelayReasonInput(e.target.value)}
                  rows={3}
                  required
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent leading-relaxed"
                  placeholder="Ví dụ: Hiện trường mưa lớn kéo dài không thể thảm nhựa nóng, hoặc vướng công trình ngầm cấp thoát nước..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsDelayModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-md text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors font-medium cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-700 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi lý do chậm</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Lightbox Xem Ảnh Khảo Sát Phóng To */}
      {previewInspectionPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setPreviewInspectionPhoto(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] bg-black rounded-lg overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setPreviewInspectionPhoto(null)}
              className="absolute top-3 right-3 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors z-10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewInspectionPhoto}
              alt="Ảnh phóng to"
              className="max-h-[85vh] w-auto object-contain rounded"
            />
          </div>
        </div>
      )}

      <ConfirmSkipStepModal
        isOpen={Boolean(skipStepKind)}
        kind={skipStepKind}
        ticketCode={incident?.ticketCode}
        currentStatus={incident?.status}
        onCancel={() => setSkipStepKind(null)}
        onConfirm={() => {
          const kind = skipStepKind;
          setSkipStepKind(null);
          if (kind === 'UNVERIFIED_INSPECTION') {
            openAssignInspectionModalDirect();
          } else if (kind === 'UNINSPECTED_CONSTRUCTION') {
            openAssignConstructionModalDirect();
          }
        }}
      />

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </div>
  );
};
