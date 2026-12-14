import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { incidentApi } from '../services/incidentApi';
import { getApiErrorMessage } from '../services/axiosClient';
import { Incident, IncidentStatus, Category, Team, Priority, Staff } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Pagination } from '../components/Pagination';
import { useToast } from '../components/Toast';
import { SelectDropdown } from '../components/SelectDropdown';
import {
  Search,
  Filter,
  ShieldAlert,
  UserCheck,
  RotateCcw,
  AlertCircle,
  Clock,
  Wrench,
  AlertTriangle,
  BarChart3,
  Truck,
  CheckCircle2,
  ThumbsUp,
  MapPin,
  X,
  Check,
  ShieldCheck,
  ClipboardList,
  HardHat,
  Star,
  Globe,
  Users,
  Zap,
  Navigation,
  Car,
  ChevronDown,
  Send,
  Compass,
  Eye,
} from 'lucide-react';
import { routingService, RouteResult } from '../services/routingService';
import { NATIONAL_34_PROVINCES } from '../data/national34Provinces';
import { ConfirmSkipStepModal, SkipStepWarningKind } from '../components/ConfirmSkipStepModal';

const LEGACY_PROVINCE_LABELS: Record<string, string> = {
  HANOI: 'Hà Nội',
  TPHCM: 'TP. Hồ Chí Minh',
  HAIPHONG: 'Hải Phòng',
  DANANG: 'Đà Nẵng',
  CANTHO: 'Cần Thơ',
  HUE: 'Huế',
  QUANGNINH: 'Quảng Ninh',
  KHANHHOA: 'Khánh Hòa',
  LAMDONG: 'Lâm Đồng',
  NGHEAN: 'Nghệ An',
  BINHDUONG: 'Bình Dương',
  DONGNAI: 'Đồng Nai',
  BACNINH: 'Bắc Ninh',
  LAOCAI: 'Lào Cai',
  CAMAU: 'Cà Mau',
};

const formatProvinceLabel = (raw?: string): string => {
  if (!raw) return '';
  const key = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (LEGACY_PROVINCE_LABELS[key]) return LEGACY_PROVINCE_LABELS[key];
  const matched = NATIONAL_34_PROVINCES.find((p) => p.id === key);
  if (matched) return matched.shortName;
  return raw.replace(/^KHU_/i, 'Khu ');
};

const formatRelativeTimeVi = (iso?: string): string => {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'Vừa xong';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  const months = Math.floor(days / 30);
  return `${months} tháng trước`;
};

const CATEGORY_UI_META: Record<string, { label: string; dotClass: string }> = {
  POTHOLE: { label: 'Ổ gà', dotClass: 'bg-rose-500' },
  ROAD_CRACK: { label: 'Vết nứt mặt đường', dotClass: 'bg-amber-500' },
  ROAD_FLOODING: { label: 'Điểm ngập úng', dotClass: 'bg-sky-500' },
  ROAD_OBSTACLE: { label: 'Chướng ngại vật', dotClass: 'bg-slate-500' },
  COMPLEX_DAMAGE: { label: 'Đa sự cố', dotClass: 'bg-violet-500' },
};

const SEVERITY_UI_META: Record<string, { label: string; className: string; dotClass?: string }> = {
  CRITICAL: {
    label: 'Khẩn cấp',
    className: 'bg-rose-50 text-rose-700 border border-rose-200 font-semibold',
    dotClass: 'bg-rose-600',
  },
  HIGH: {
    label: 'Nghiêm trọng',
    className: 'bg-amber-50 text-amber-700 border border-amber-200 font-medium',
  },
  MEDIUM: {
    label: 'Trung bình',
    className: 'bg-slate-100 text-slate-700 font-medium',
  },
  LOW: {
    label: 'Thấp',
    className: 'bg-slate-50 text-slate-500 font-medium',
  },
};

export const DispatchQueuePage: React.FC = () => {
  const toast = useToast();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Phân trang chuẩn Spring Data
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(10);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [dispatchDropdownIncidentId, setDispatchDropdownIncidentId] = useState<number | null>(null);
  const [skipStepPrompt, setSkipStepPrompt] = useState<{
    kind: SkipStepWarningKind;
    incident: Incident;
  } | null>(null);

  // Teams & Staff
  const [teams, setTeams] = useState<Team[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);

  // Modal Giao Khảo Sát (Giai đoạn 3)
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [isAssignInspectionModalOpen, setIsAssignInspectionModalOpen] = useState<boolean>(false);
  const [inspectionTeamId, setInspectionTeamId] = useState<number>(1);
  const [inspectionPriority, setInspectionPriority] = useState<Priority>('HIGH');
  const [inspectionNotes, setInspectionNotes] = useState<string>('Khảo sát đo đạc hiện trường trong 60 phút');

  // Modal Giao Thi Công (Giai đoạn 5)
  const [isAssignConstructionModalOpen, setIsAssignConstructionModalOpen] = useState<boolean>(false);
  const [constructionTeamId, setConstructionTeamId] = useState<number>(2);
  const [constructionPriority, setConstructionPriority] = useState<Priority>('HIGH');
  const [workPlan, setWorkPlan] = useState<string>('Cào bóc 4cm, thảm BTN C12.5 đầm lèn đạt K98');
  const [plannedDeadline, setPlannedDeadline] = useState<string>('');
  const [safetyNotes, setSafetyNotes] = useState<string>('Bố trí rào chắn cọc tiêu và đèn cảnh báo ban đêm');
  const [fastTrackReason, setFastTrackReason] = useState<string>('');

  // Modal Từ chối
  const [isRejectModalOpen, setIsRejectModalOpen] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>('Ảnh chụp chưa rõ hoặc nằm ngoài phạm vi xử lý của hệ thống');

  // Modal Yêu cầu khảo sát lại (Giai đoạn 5)
  const [isRejectInspectionModalOpen, setIsRejectInspectionModalOpen] = useState<boolean>(false);
  const [inspectionRevisionReason, setInspectionRevisionReason] = useState<string>('');
  const [isSubmittingInspectionRevision, setIsSubmittingInspectionRevision] = useState<boolean>(false);

  // Modal Yêu cầu thi công lại (Giai đoạn 7)
  const [isReworkModalOpen, setIsReworkModalOpen] = useState<boolean>(false);
  const [reworkInstructions, setReworkInstructions] = useState<string>('');
  const [isSubmittingRework, setIsSubmittingRework] = useState<boolean>(false);

  // Lộ trình OSRM thời gian thực
  const [routeDetails, setRouteDetails] = useState<Record<number, RouteResult>>({});

  const toLocalDateTimeInputValue = (date: Date) => {
    const offsetMs = date.getTimezoneOffset() * 60 * 1000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  };

  const fetchIncidents = (targetPage = page, targetSize = pageSize, overrideSearch?: string) => {
    const activeSearch = overrideSearch !== undefined ? overrideSearch : search;
    setLoading(true);
    incidentApi
      .getIncidents({
        status: statusFilter === 'ALL' ? undefined : (statusFilter as IncidentStatus),
        category: categoryFilter === 'ALL' ? undefined : (categoryFilter as Category),
        search: activeSearch.trim() || undefined,
        page: targetPage,
        size: targetSize,
      })
      .then((res) => {
        const rawList = res.data?.content || [];
        const sortedList = [...rawList].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setIncidents(sortedList);
        setTotalPages(res.data?.totalPages || 0);
        setTotalElements(res.data?.totalElements || 0);
      })
      .catch(() => {
        setIncidents([]);
        setTotalPages(0);
        setTotalElements(0);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchIncidents(page, pageSize);
  }, [page, pageSize, statusFilter, categoryFilter]);

  useEffect(() => {
    incidentApi
      .getStaffList()
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setStaffList(res.data);
        }
      })
      .catch(() => {});

    incidentApi
      .getTeams()
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setTeams(res.data);
          const insp = res.data.find((t) => t.teamType === 'INSPECTION') || res.data[0];
          setInspectionTeamId(insp.id);
          const constr = res.data.find((t) => t.teamType === 'CONSTRUCTION' || t.teamType === 'EMERGENCY') || res.data[0];
          setConstructionTeamId(constr.id);
        }
      })
      .catch(() => {});
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    fetchIncidents(0, pageSize);
  };

  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
    setPage(0);
    fetchIncidents(0, pageSize, '');
  };

  // Helper tính cự ly địa lý (Haversine Formula - Đơn vị: km)
  const calculateDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371; // Bán kính Trái Đất (km)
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

  // Helper ước tính thời gian di chuyển (vận tốc nội đô ~22km/h + 3 phút chuẩn bị xuất phát)
  const getEstimatedTravelMinutes = (distanceKm: number): number => {
    return Math.max(5, Math.round((distanceKm / 22) * 60) + 3);
  };

  // Helper kiểm tra địa bàn phụ trách & cự ly cơ động từ Trụ sở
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

    // 1. Nếu cự ly trong vòng 10km từ trụ sở trạm đóng quân -> Phản ứng nhanh
    if (distKm !== undefined && distKm <= 10.0) {
      return { isMatch: true, districtLabel: `Gần hiện trường (${distKm.toFixed(1)} km)` };
    }

    // 2. So khớp theo tỉnh / thành phố hoặc quận huyện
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

    // 3. So khớp theo hành lang tuyến đường
    if (teamCorridor) {
      const corridors = teamCorridor.toLowerCase().split(/[&,+/()]/).map((s) => s.trim()).filter((s) => s.length > 3);
      for (const c of corridors) {
        if (c && addr.includes(c)) {
          return { isMatch: true, districtLabel: 'Cùng tuyến đường phụ trách' };
        }
      }
    }

    if (distKm !== undefined && distKm <= 25.0) {
      return { isMatch: true, districtLabel: `Trong phạm vi hỗ trợ (${distKm.toFixed(1)} km)` };
    }

    if (distKm !== undefined) {
      if (distKm <= 80.0) {
        return { isMatch: false, districtLabel: `Khu vực lân cận (${distKm.toFixed(0)} km)` };
      }
      return { isMatch: false, districtLabel: `Ngoại tỉnh (${distKm.toFixed(0)} km)` };
    }

    return { isMatch: false, districtLabel: 'Khu vực khác' };
  };

  // Helper xác định tọa độ sự cố
  const getIncidentCoordinates = (inc: Incident | null) => {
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

  // Helper xác định tọa độ trụ sở tổ đội
  const getTeamCoordinates = (team: Team) => {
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

  // Nạp định tuyến đường bộ thực tế qua OSRM API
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

  // Helper tính khoảng cách GPS, thời gian ETA, đối soát khu vực và chấm điểm phù hợp
  const getTeamDistanceAndEta = (team: Team, incident: Incident | null) => {
    const incPos = getIncidentCoordinates(incident);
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
    const zoneResult = checkZoneMatch(incident?.address, team.zoneName, team.corridor, team.baseAddress, distKm);

    // Thuật toán chấm điểm phù hợp chuẩn hóa (Thang 100 điểm, bảo đảm phân hóa rõ rệt):
    // - Điểm cơ sở: 70 điểm
    // - Cùng địa bàn phụ trách: +15 điểm
    // - Trạng thái rảnh việc (0 việc): +20 điểm (ưu tiên cao nhất để dàn đều tải lực lượng)
    // - Đang có việc (1-2 việc): trừ 5 điểm / việc dở dang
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
  const getSortedTeamsForSelection = (candidateTeams: Team[], incident: Incident | null) => {
    return [...candidateTeams].sort((a, b) => {
      const infoA = getTeamDistanceAndEta(a, incident);
      const infoB = getTeamDistanceAndEta(b, incident);

      // 1. So khớp theo điểm phù hợp tổng hợp (Chênh lệch từ 2 điểm trở lên)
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

  const openAssignInspectionModalDirect = (incident: Incident) => {
    setSelectedIncident(incident);
    const defaultPriority: Priority = incident.severity === 'CRITICAL' ? 'CRITICAL' : incident.severity === 'HIGH' ? 'HIGH' : 'NORMAL';
    setInspectionPriority(defaultPriority);
    const candidateTeams = teams.filter((t) => t.teamType === 'INSPECTION' || t.teamType === 'EMERGENCY');
    const sorted = getSortedTeamsForSelection(candidateTeams.length > 0 ? candidateTeams : teams, incident);
    if (sorted.length > 0) {
      setInspectionTeamId(sorted[0].id);
    }
    fetchDrivingRoutes(candidateTeams.length > 0 ? candidateTeams : teams, incident);
    setIsAssignInspectionModalOpen(true);
  };

  const handleOpenAssignInspectionModal = (incident: Incident) => {
    if (incident.status !== 'VERIFIED') {
      setSkipStepPrompt({ kind: 'UNVERIFIED_INSPECTION', incident });
      return;
    }
    openAssignInspectionModalDirect(incident);
  };

  const handleAssignInspectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    try {
      await incidentApi.assignInspection(selectedIncident.id, {
        teamId: inspectionTeamId,
        priority: inspectionPriority,
        notes: inspectionNotes,
      });
      toast.success(`Đã giao khảo sát ${selectedIncident.ticketCode} cho đội khảo sát!`, 'Giao việc thành công');
      fetchIncidents(page, pageSize);
      setIsAssignInspectionModalOpen(false);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể giao khảo sát'), 'Lỗi điều phối');
    }
  };

  const openAssignConstructionModalDirect = (incident: Incident) => {
    setSelectedIncident(incident);
    const isHotspot = Boolean(incident.upvoteCount && incident.upvoteCount >= 5);
    const isElevated = Boolean(incident.upvoteCount && incident.upvoteCount >= 3);
    const slaHours = (isHotspot || incident.severity === 'CRITICAL') ? 4 : (isElevated || incident.severity === 'HIGH') ? 24 : incident.severity === 'MEDIUM' ? 72 : 168;
    const defaultPriority: Priority = incident.assignment?.priority || (isHotspot || incident.severity === 'CRITICAL' ? 'CRITICAL' : isElevated || incident.severity === 'HIGH' ? 'HIGH' : 'NORMAL');
    setConstructionPriority(defaultPriority);
    const date = incident.plannedDeadline
      ? new Date(incident.plannedDeadline)
      : new Date(Date.now() + slaHours * 3600 * 1000);
    setPlannedDeadline(toLocalDateTimeInputValue(date));

    // Nếu chưa có biên bản khảo sát hiện trường -> kích hoạt quy trình xử lý nhanh khẩn cấp
    const isFastTrack = !incident.inspection;
    setFastTrackReason(
      isFastTrack
        ? 'Sự cố khẩn cấp trên tuyến đường chính, cần sửa chữa ngay để đảm bảo an toàn'
        : ''
    );

    const candidateTeams = teams.filter((t) => t.teamType === 'CONSTRUCTION' || t.teamType === 'EMERGENCY');
    const sorted = getSortedTeamsForSelection(candidateTeams.length > 0 ? candidateTeams : teams, incident);
    if (sorted.length > 0) {
      setConstructionTeamId(sorted[0].id);
    }
    fetchDrivingRoutes(candidateTeams.length > 0 ? candidateTeams : teams, incident);
    setIsAssignConstructionModalOpen(true);
  };

  const handleOpenAssignConstructionModal = (incident: Incident) => {
    if (incident.status !== 'INSPECTED' && !incident.inspection) {
      setSkipStepPrompt({ kind: 'UNINSPECTED_CONSTRUCTION', incident });
      return;
    }
    openAssignConstructionModalDirect(incident);
  };

  const handleAssignConstructionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;

    if (!constructionTeamId) {
      toast.warning('Bạn chưa chọn đội thi công phụ trách.', 'Chưa chọn đội');
      return;
    }
    if (!workPlan || workPlan.trim().length < 10) {
      toast.warning('Vui lòng mô tả phương án sửa chữa ít nhất 10 ký tự.', 'Thiếu thông tin');
      return;
    }

    const isFastTrack = !selectedIncident.inspection;
    if (isFastTrack) {
      if (!fastTrackReason || fastTrackReason.trim().length < 10) {
        toast.warning(
          'Khi chọn xử lý nhanh (bỏ qua khảo sát), bạn vui lòng ghi rõ lý do khẩn cấp ít nhất 10 ký tự.',
          'Cần ghi rõ lý do'
        );
        return;
      }
    }

    if (plannedDeadline) {
      const deadlineDate = new Date(plannedDeadline);
      if (deadlineDate <= new Date()) {
        toast.warning('Thời hạn hoàn thành cần nằm sau thời điểm hiện tại.', 'Thời hạn chưa hợp lệ');
        return;
      }
    }

    try {
      await incidentApi.assignConstruction(selectedIncident.id, {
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
          ? `Đã bật xử lý nhanh và giao thi công ${selectedIncident.ticketCode}!`
          : `Đã giao ${selectedIncident.ticketCode} cho đội thi công!`,
        'Giao việc thành công'
      );
      fetchIncidents(page, pageSize);
      setIsAssignConstructionModalOpen(false);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể giao thi công'), 'Lỗi điều phối');
    }
  };

  const handleVerifyIncident = async (incidentId: number) => {
    try {
      await incidentApi.verifyIncident(incidentId);
      toast.success('Đã xác nhận sự cố hợp lệ!', 'Xác nhận thành công');
      fetchIncidents(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể xác nhận sự cố'), 'Thông báo');
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;

    if (!rejectionReason || rejectionReason.trim().length < 10) {
      toast.warning('Vui lòng nhập lý do từ chối ít nhất 10 ký tự.', 'Lý do chưa rõ');
      return;
    }

    try {
      await incidentApi.rejectIncident(selectedIncident.id, { rejectionReason: rejectionReason.trim() });
      toast.warning(`Đã từ chối phản ánh ${selectedIncident.ticketCode}`, 'Đã từ chối');
      setIncidents((prev) =>
        prev.map((item) =>
          item.id === selectedIncident.id ? { ...item, status: 'REJECTED' as IncidentStatus } : item
        )
      );
      setIsRejectModalOpen(false);
      fetchIncidents(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể từ chối sự cố'), 'Thông báo');
    }
  };

  const handleRejectInspectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    if (!inspectionRevisionReason || inspectionRevisionReason.trim().length < 5) {
      toast.warning('Vui lòng ghi rõ lý do cần khảo sát lại (tối thiểu 5 ký tự).', 'Chưa nhập lý do');
      return;
    }
    setIsSubmittingInspectionRevision(true);
    try {
      await incidentApi.rejectInspectionReport(selectedIncident.id, { reason: inspectionRevisionReason.trim() });
      toast.info(`Đã gửi yêu cầu đội khảo sát kiểm tra lại ${selectedIncident.ticketCode}`, 'Đã gửi yêu cầu');
      setIsRejectInspectionModalOpen(false);
      setInspectionRevisionReason('');
      fetchIncidents(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi yêu cầu khảo sát lại'), 'Thông báo');
    } finally {
      setIsSubmittingInspectionRevision(false);
    }
  };

  const handleReworkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    if (!reworkInstructions || reworkInstructions.trim().length < 5) {
      toast.warning('Vui lòng ghi rõ điểm cần sửa lại (tối thiểu 5 ký tự).', 'Chưa nhập nội dung');
      return;
    }
    setIsSubmittingRework(true);
    try {
      await incidentApi.reviewAcceptance(selectedIncident.id, {
        approved: false,
        reworkReason: reworkInstructions.trim(),
        notes: 'Yêu cầu sửa chữa lại từ bảng điều phối',
      });
      toast.info(`Đã gửi yêu cầu đội thi công sửa lại ${selectedIncident.ticketCode}`, 'Yêu cầu sửa lại');
      setIsReworkModalOpen(false);
      setReworkInstructions('');
      fetchIncidents(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi yêu cầu sửa lại'), 'Thông báo');
    } finally {
      setIsSubmittingRework(false);
    }
  };

  const handleQuickApproveAcceptance = async (incidentId: number) => {
    try {
      await incidentApi.reviewAcceptance(incidentId, {
        approved: true,
        notes: 'Xác nhận hoàn thành đạt yêu cầu từ bảng điều phối',
      });
      toast.success('Đã xác nhận hoàn thành sửa chữa!', 'Nghiệm thu thành công');
      fetchIncidents(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể duyệt nghiệm thu'), 'Thông báo');
    }
  };

  const aiIncidents = incidents.filter(
    (i) => i.aiDetection?.confidence !== undefined && i.aiDetection?.confidence !== null
  );
  const avgConfidence =
    aiIncidents.length > 0
      ? (
          (aiIncidents.reduce((acc, curr) => acc + Number(curr.aiDetection?.confidence || 0), 0) /
            aiIncidents.length) *
          100
        ).toFixed(1) + '%'
      : '---';

  const resolvedList = incidents.filter(
    (i) =>
      (i.status === 'RESOLVED' || i.status === 'CLOSED') &&
      i.resolvedAt &&
      i.createdAt &&
      new Date(i.resolvedAt).getTime() > new Date(i.createdAt).getTime()
  );
  const avgHours =
    resolvedList.length > 0
      ? (
          resolvedList.reduce((acc, curr) => {
            const diffMs = new Date(curr.resolvedAt!).getTime() - new Date(curr.createdAt).getTime();
            return acc + diffMs / (1000 * 60 * 60);
          }, 0) / resolvedList.length
        ).toFixed(1) + ' giờ'
      : '---';

  return (
    <div className="flex flex-col gap-5 py-4 pb-24">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-lg border border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wide">
            <ShieldAlert className="w-4 h-4 text-blue-600" />
            <span>Điều phối & phân công đội xử lý</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">
            Hàng đợi điều phối sự cố
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Xem xét phản ánh, phân công đội khảo sát hoặc thi công và theo dõi tiến độ khắc phục.
          </p>
        </div>

        {/* Nút sang Trung Tâm Phân Tích KPI */}
        <div className="flex items-center gap-2.5">
          <Link
            to="/analytics"
            className="px-3.5 py-2 rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center gap-1.5 font-medium text-xs transition-colors"
          >
            <BarChart3 className="w-4 h-4 text-slate-500" />
            <span>Thống kê hiệu suất</span>
          </Link>
          <div className="px-3.5 py-2 rounded-md bg-slate-50 border border-slate-200 flex items-center gap-2">
            <span className="text-xs text-slate-500">Tổng sự cố:</span>
            <span className="text-sm font-bold text-slate-900 leading-none">{totalElements}</span>
          </div>
        </div>
      </div>

      {/* 4 Thẻ KPI vắn tắt */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Critical SLA At Risk */}
        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Cần ưu tiên gấp</div>
            <div className="text-xl font-bold text-rose-600 mt-0.5">
              {incidents.filter((i) => i.severity === 'CRITICAL' || Boolean(i.upvoteCount && i.upvoteCount >= 5) || i.flag === 'DISPUTED').length} sự cố
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Nên xử lý trong 24h</div>
          </div>
          <div className="p-2 rounded-md bg-rose-50 text-rose-600">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>

        {/* Card 2: AI Confidence Median */}
        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Độ chính xác nhận diện</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">{avgConfidence}</div>
            <div className="text-[11px] text-emerald-600 font-medium mt-0.5">Hỗ trợ phân loại ảnh</div>
          </div>
          <div className="p-2 rounded-md bg-blue-50 text-blue-600">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        {/* Card 3: Active Crew Dispatches */}
        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Đội ngũ hiện trường</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">
              {teams.length} đội
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {teams.filter((t) => t.isActive).length} đội đang sẵn sàng
            </div>
          </div>
          <div className="p-2 rounded-md bg-slate-100 text-slate-600">
            <Truck className="w-4 h-4" />
          </div>
        </div>

        {/* Card 4: Mean Resolution Speed */}
        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Thời gian xử lý trung bình</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">{avgHours}</div>
            <div className="text-[11px] text-emerald-600 font-medium mt-0.5">Đúng tiến độ dự kiến</div>
          </div>
          <div className="p-2 rounded-md bg-emerald-50 text-emerald-600">
            <Clock className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Cảnh báo khiếu nại chất lượng */}
      {incidents.some((i) => i.flag === 'DISPUTED') && (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-md bg-rose-600 text-white">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-xs text-rose-800 flex items-center gap-2">
                <span>Lưu ý: Có sự cố người dân phản hồi chưa hài lòng sau sửa chữa</span>
                <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[10px] font-medium">
                  {incidents.filter((i) => i.flag === 'DISPUTED').length} sự cố
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Người dân cho biết mặt đường sau khi sửa vẫn chưa ổn. Bạn hãy kiểm tra lại và điều phối xử lý bổ sung nhé.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearch('DISPUTED');
              setPage(0);
              fetchIncidents(0, pageSize, 'DISPUTED');
            }}
            className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs transition-colors flex items-center gap-1.5 shrink-0"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Xem các ca khiếu nại</span>
          </button>
        </div>
      )}

      {/* Cảnh báo & Lọc nhanh sự cố quá hạn SLA */}
      {incidents.some(
        (i) =>
          i.flag === 'SLA_OVERDUE' ||
          (i.plannedDeadline &&
            Date.now() > new Date(i.plannedDeadline).getTime() &&
            !['RESOLVED', 'CLOSED', 'REJECTED'].includes(i.status))
      ) && (
        <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-md bg-amber-600 text-white">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-xs text-amber-900 flex items-center gap-2">
                <span>Cảnh báo: Có sự cố đã vượt quá hạn hoàn thành SLA</span>
                <span className="px-1.5 py-0.2 rounded bg-amber-600 text-white text-[10px] font-medium">
                  {
                    incidents.filter(
                      (i) =>
                        i.flag === 'SLA_OVERDUE' ||
                        (i.plannedDeadline &&
                          Date.now() > new Date(i.plannedDeadline).getTime() &&
                          !['RESOLVED', 'CLOSED', 'REJECTED'].includes(i.status))
                    ).length
                  }{' '}
                  sự cố
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Hệ thống tự động gắn cờ SLA_OVERDUE cho các hồ sơ trễ hạn để ban điều hành đôn đốc tổ đội xử lý kịp thời.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearch('SLA_OVERDUE');
              setPage(0);
              fetchIncidents(0, pageSize, 'SLA_OVERDUE');
            }}
            className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs transition-colors flex items-center gap-1.5 shrink-0"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Lọc quá hạn SLA</span>
          </button>
        </div>
      )}

      {/* Thanh Bộ Lọc & Tìm Kiếm */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Input Tìm kiếm */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Tìm theo mã phiếu (#RC-...), tên đường..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-md bg-white text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent font-medium text-slate-900"
            />
          </div>

          {/* Lọc Thể Loại */}
          <div className="md:col-span-3">
            <SelectDropdown
              value={categoryFilter}
              onChange={(val) => {
                setCategoryFilter(val);
                setPage(0);
              }}
              options={[
                { value: 'ALL', label: 'Tất cả loại sự cố' },
                { value: 'POTHOLE', label: 'Ổ gà / Hố sụt' },
                { value: 'ROAD_CRACK', label: 'Vết nứt mặt đường' },
                { value: 'ROAD_FLOODING', label: 'Điểm ngập úng' },
                { value: 'ROAD_OBSTACLE', label: 'Chướng ngại vật' },
              ]}
              buttonClassName="py-2"
            />
          </div>

          {/* Lọc Trạng Thái */}
          <div className="md:col-span-3">
            <SelectDropdown
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(0);
              }}
              searchable
              searchPlaceholder="Tìm trạng thái..."
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'SUBMITTED', label: '1. Mới gửi lên' },
                { value: 'AI_ANALYZED', label: '2. Đã nhận diện ảnh' },
                { value: 'VERIFIED', label: '2. Đã xác nhận' },
                { value: 'INSPECTION_ASSIGNED', label: '3. Đã giao khảo sát' },
                { value: 'INSPECTING', label: '4. Đang khảo sát' },
                { value: 'INSPECTED', label: '4. Đã có kết quả khảo sát' },
                { value: 'ASSIGNED', label: '5. Đã giao thi công' },
                { value: 'IN_PROGRESS', label: '6. Đang sửa chữa' },
                { value: 'PENDING_ACCEPTANCE', label: '6. Chờ nghiệm thu' },
                { value: 'RESOLVED', label: '7. Đã hoàn thành' },
                { value: 'REWORK_REQUIRED', label: 'Cần sửa lại' },
                { value: 'DISPUTED', label: 'Đang khiếu nại' },
                { value: 'CLOSED', label: 'Đã đóng hồ sơ' },
                { value: 'WITHDRAWN', label: 'Người dân đã rút' },
                { value: 'DUPLICATE', label: 'Trùng lặp' },
                { value: 'REJECTED', label: 'Đã từ chối' },
              ]}
              buttonClassName="py-2"
            />
          </div>

          {/* Nút Tìm kiếm & Đặt lại */}
          <div className="md:col-span-2 flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 py-2 px-3 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors flex items-center justify-center gap-1.5"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Lọc</span>
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              title="Đặt lại bộ lọc"
              aria-label="Đặt lại bộ lọc"
              className="p-2 rounded-md border border-slate-300 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>

      {/* Bảng Hàng Đợi Sự Cố */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-visible">
        <div className="overflow-x-auto min-h-[340px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[#64748B] uppercase text-[11px] font-semibold tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-2.5 whitespace-nowrap">Mã sự cố</th>
                <th className="py-3 px-2.5">Ảnh &amp; Vị trí</th>
                <th className="py-3 px-2.5 whitespace-nowrap">Loại sự cố</th>
                <th className="py-3 px-2.5 whitespace-nowrap">Mức độ</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">Độ tin cậy</th>
                <th className="py-3 px-2.5 whitespace-nowrap">Trạng thái</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <div className="inline-block animate-spin rounded-full h-5 w-5 border-2 border-blue-600 border-t-transparent mb-2"></div>
                    <div>Đang tải danh sách sự cố...</div>
                  </td>
                </tr>
              ) : incidents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <AlertCircle className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    <p className="font-medium">Không có sự cố nào phù hợp với bộ lọc bạn chọn.</p>
                  </td>
                </tr>
              ) : (
                incidents.map((incident) => {
                  const isDisputed = incident.flag === 'DISPUTED';
                  const provinceLabel = formatProvinceLabel(incident.routeCorridor);
                  const categoryMeta = CATEGORY_UI_META[incident.category] || {
                    label: incident.category,
                    dotClass: 'bg-slate-400',
                  };
                  const severityMeta = SEVERITY_UI_META[incident.severity] || SEVERITY_UI_META.MEDIUM;
                  const confPct = incident.aiDetection?.confidence
                    ? incident.aiDetection.confidence * 100
                    : null;
                  return (
                    <tr
                      key={incident.id}
                      className={`transition-colors ${
                        isDisputed
                          ? 'bg-rose-50/50 border-l-4 border-l-rose-600 hover:bg-rose-50/80'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Mã Ticket + Thời gian tương đối */}
                      <td className="py-2.5 px-2.5 align-middle whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 items-start whitespace-nowrap">
                          <Link
                            to={`/incidents/${incident.id}`}
                            className="font-mono font-semibold text-[#0F172A] hover:text-blue-600 hover:underline tabular-nums"
                          >
                            {incident.ticketCode}
                          </Link>
                          <span className="text-[11px] text-[#64748B] tabular-nums">
                            {formatRelativeTimeVi(incident.createdAt)}
                          </span>
                          {isDisputed && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold whitespace-nowrap mt-0.5">
                              <AlertTriangle className="w-2.5 h-2.5" /> Có khiếu nại
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Thumbnail & Địa chỉ • Tỉnh thành */}
                      <td className="py-2.5 px-2.5 align-middle">
                        <div className="flex items-center gap-2">
                          <img
                            src={incident.imageUrl}
                            alt={incident.title}
                            className="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0"
                          />
                          <div className="flex flex-col min-w-0">
                            <span className="font-semibold text-[#0F172A] line-clamp-1 max-w-[160px]" title={incident.title}>
                              {incident.title}
                            </span>
                            <div className="flex items-center gap-1 mt-0.5 text-[11px] text-[#64748B] min-w-0">
                              <span className="truncate max-w-[100px]" title={incident.address}>
                                {incident.address || `${incident.latitude?.toFixed(5)}, ${incident.longitude?.toFixed(5)}`}
                              </span>
                              {provinceLabel && (
                                <span className="shrink-0 font-medium text-slate-600">
                                  • {provinceLabel}
                                </span>
                              )}
                              {incident.flag === 'POTENTIAL_DUPLICATE' && (
                                <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-amber-50 text-amber-700 text-[10px] font-medium shrink-0" title="Có báo cáo khác gần vị trí này (<25m)">
                                  <AlertCircle className="w-2.5 h-2.5 text-amber-600" /> Trùng
                                </span>
                              )}
                              {incident.upvoteCount != null && incident.upvoteCount > 1 && (
                                <span className="text-[10px] font-medium text-slate-600 tabular-nums shrink-0" title="Lượt người dân ủng hộ">
                                  • {incident.upvoteCount}
                                </span>
                              )}
                            </div>
                            {isDisputed && incident.reworkReason && (
                              <span className="text-[11px] text-rose-700 font-medium italic mt-1 line-clamp-1 max-w-[160px]" title={incident.reworkReason}>
                                Phản hồi: &quot;{incident.reworkReason}&quot;
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Phân loại: Badge trung tính + chấm tròn 6px */}
                      <td className="py-2.5 px-2.5 align-middle whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-[#334155]">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${categoryMeta.dotClass}`} />
                          <span>{categoryMeta.label}</span>
                        </span>
                      </td>

                      {/* Mức độ: Nhận biết ngay sự cố Khẩn cấp / Nghiêm trọng */}
                      <td className="py-2.5 px-2.5 align-middle whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] whitespace-nowrap ${severityMeta.className}`}>
                          {severityMeta.dotClass && (
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${severityMeta.dotClass}`} />
                          )}
                          <span>{severityMeta.label}</span>
                        </span>
                      </td>

                      {/* AI Confidence: Text thuần căn phải tabular-nums (<80% cảnh báo cam/đỏ) */}
                      <td className="py-2.5 px-2.5 align-middle text-right whitespace-nowrap tabular-nums">
                        {confPct !== null ? (
                          <span
                            className={`font-mono text-xs font-semibold ${
                              confPct < 80
                                ? 'text-amber-600'
                                : confPct >= 85
                                  ? 'text-emerald-700'
                                  : 'text-[#334155]'
                            }`}
                          >
                            {confPct.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono text-xs">—</span>
                        )}
                      </td>

                      {/* Status Badge (Cột duy nhất giữ badge màu ngữ nghĩa) */}
                      <td className="py-2.5 px-2.5 align-middle whitespace-nowrap">
                        <div className="inline-flex flex-col gap-1 items-start whitespace-nowrap">
                          <StatusBadge status={incident.status} />
                          {isDisputed && (
                            <span className="text-[10px] font-semibold text-rose-600 whitespace-nowrap">
                              Cần kiểm tra lại
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Thao tác: Outline mảnh, không nút solid lặp lại */}
                      <td className="py-2.5 px-2.5 align-middle text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          {isDisputed ? (
                            <>
                              <Link
                                to={`/incidents/${incident.id}`}
                                className="h-7.5 px-2.5 rounded-md border border-rose-300 bg-rose-50/80 hover:bg-rose-100 text-rose-700 font-medium text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.5} />
                                <span>Xử lý khiếu nại</span>
                              </Link>
                              <Link
                                to={`/incidents/${incident.id}`}
                                title="Xem chi tiết sự cố"
                                className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-md border border-slate-300 bg-white hover:border-blue-600 hover:text-blue-600 text-slate-500 transition-colors shrink-0"
                              >
                                <Eye className="w-4 h-4" strokeWidth={1.5} />
                              </Link>
                            </>
                          ) : (
                            <>
                              {/* Giai đoạn 3: Phản ánh mới -> Nút Điều phối outline mảnh */}
                              {['SUBMITTED', 'AI_ANALYZED', 'VERIFIED'].includes(incident.status) && (
                                <div className="relative inline-block text-left">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDispatchDropdownIncidentId(dispatchDropdownIncidentId === incident.id ? null : incident.id);
                                    }}
                                    className="h-7.5 px-2.5 rounded-md border border-slate-300 bg-white hover:border-blue-600 hover:text-blue-600 text-[#334155] font-medium text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                                    title="Chọn cách xử lý sự cố"
                                  >
                                    <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                                    <span>Điều phối</span>
                                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${dispatchDropdownIncidentId === incident.id ? 'rotate-180' : ''}`} strokeWidth={1.5} />
                                  </button>

                                  {dispatchDropdownIncidentId === incident.id && (
                                    <>
                                      <div
                                        className="fixed inset-0 z-30"
                                        onClick={() => setDispatchDropdownIncidentId(null)}
                                      />
                                      <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white shadow-xl border border-slate-200 py-1.5 z-40 text-left animate-in fade-in zoom-in-95 duration-100">
                                        <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                                          Chọn bước xử lý tiếp theo
                                        </div>

                                        {['SUBMITTED', 'AI_ANALYZED'].includes(incident.status) && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setDispatchDropdownIncidentId(null);
                                              handleVerifyIncident(incident.id);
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
                                            setDispatchDropdownIncidentId(null);
                                            handleOpenAssignInspectionModal(incident);
                                          }}
                                          className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-start gap-2.5 transition-colors cursor-pointer group"
                                        >
                                          <div className="w-6 h-6 rounded-md bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                                            <ClipboardList className="w-3.5 h-3.5" />
                                          </div>
                                          <div>
                                            <div className="text-xs font-semibold text-slate-800 group-hover:text-blue-700">1. Giao đội khảo sát</div>
                                            <div className="text-[11px] text-slate-500 leading-tight mt-0.5">Kiểm tra thực tế & đo đạc hư hỏng</div>
                                          </div>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDispatchDropdownIncidentId(null);
                                            handleOpenAssignConstructionModal(incident);
                                          }}
                                          className="w-full px-3 py-2 text-left hover:bg-emerald-50 flex items-start gap-2.5 transition-colors cursor-pointer group border-t border-slate-100"
                                        >
                                          <div className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                                            <HardHat className="w-3.5 h-3.5" />
                                          </div>
                                          <div>
                                            <div className="text-xs font-semibold text-slate-800 group-hover:text-emerald-700 flex items-center gap-1.5">
                                              <span>2. Giao thi công ngay</span>
                                              {(incident.severity === 'CRITICAL' || Boolean(incident.upvoteCount && incident.upvoteCount >= 5)) && (
                                                <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1 py-0.2 rounded border border-amber-300">Khẩn</span>
                                              )}
                                            </div>
                                            <div className="text-[11px] text-slate-500 leading-tight mt-0.5">Xử lý nhanh, không cần khảo sát trước</div>
                                          </div>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDispatchDropdownIncidentId(null);
                                            setSelectedIncident(incident);
                                            setIsRejectModalOpen(true);
                                          }}
                                          className="w-full px-3 py-2 text-left hover:bg-rose-50 flex items-start gap-2.5 transition-colors cursor-pointer group border-t border-slate-100"
                                        >
                                          <div className="w-6 h-6 rounded-md bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-rose-600 group-hover:text-white transition-colors">
                                            <X className="w-3.5 h-3.5" />
                                          </div>
                                          <div>
                                            <div className="text-xs font-semibold text-slate-800 group-hover:text-rose-700">3. Từ chối phản ánh</div>
                                            <div className="text-[11px] text-slate-500 leading-tight mt-0.5">Ngoài phạm vi hoặc thông tin chưa đúng</div>
                                          </div>
                                        </button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              )}

                              {/* Giai đoạn 5: Đã khảo sát -> Giao thi công (Chính) & Khảo sát lại (Phụ) */}
                              {incident.status === 'INSPECTED' && (
                                <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                  <button
                                    onClick={() => handleOpenAssignConstructionModal(incident)}
                                    title="Xem kết quả khảo sát và giao đội thi công"
                                    className="h-7.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium transition-colors text-xs inline-flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
                                  >
                                    <HardHat className="w-3.5 h-3.5 shrink-0" />
                                    <span>Giao thi công</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setSelectedIncident(incident);
                                      setInspectionRevisionReason('');
                                      setIsRejectInspectionModalOpen(true);
                                    }}
                                    title="Nhờ đội khảo sát kiểm tra hoặc bổ sung thêm thông tin"
                                    className="h-7.5 px-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-medium transition-colors text-xs inline-flex items-center gap-1 shadow-2xs cursor-pointer whitespace-nowrap"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                    <span>Khảo sát lại</span>
                                  </button>
                                </div>
                              )}

                              {/* Giai đoạn 7: Chờ nghiệm thu -> Duyệt nghiệm thu (Chính) & Thi công lại (Phụ) */}
                              {['PENDING_ACCEPTANCE', 'PENDING_INSPECTION'].includes(incident.status) && (
                                <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                  <button
                                    onClick={() => handleQuickApproveAcceptance(incident.id)}
                                    title="Xác nhận công trình đã sửa xong đạt yêu cầu"
                                    className="h-7.5 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs inline-flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                    <span>Duyệt nghiệm thu</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setSelectedIncident(incident);
                                      setReworkInstructions('');
                                      setIsReworkModalOpen(true);
                                    }}
                                    title="Chưa đạt yêu cầu, nhờ đội thi công sửa lại"
                                    className="h-7.5 px-2.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-medium transition-colors text-xs inline-flex items-center gap-1 shadow-2xs cursor-pointer whitespace-nowrap"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                    <span>Thi công lại</span>
                                  </button>
                                </div>
                              )}

                              {/* Nút icon xem hồ sơ chi tiết sự cố thống nhất */}
                              <Link
                                to={`/incidents/${incident.id}`}
                                title="Xem chi tiết sự cố"
                                className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-blue-600 transition-colors shrink-0 shadow-2xs"
                              >
                                <Eye className="w-4 h-4" />
                              </Link>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        <div className="p-3 border-t border-slate-200">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalElements={totalElements}
            pageSize={pageSize}
            onPageChange={(newPage) => setPage(newPage)}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(0);
            }}
          />
        </div>
      </div>

      {/* Modal Giao Khảo Sát Hiện Trường (Giai đoạn 3) */}
      {isAssignInspectionModalOpen && selectedIncident && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center">
                  <ClipboardList className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Giao việc cho đội khảo sát</h3>
                  <span className="font-mono text-xs text-blue-700 font-medium">{selectedIncident.ticketCode}</span>
                </div>
              </div>
              <button
                onClick={() => setIsAssignInspectionModalOpen(false)}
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
                selectedIncident
              );
              const currentTeam = teams.find((t) => t.id === inspectionTeamId) || candidateTeams[0];
              const isZoneMatch = currentTeam ? checkZoneMatch(selectedIncident.address, currentTeam.zoneName, currentTeam.corridor, currentTeam.baseAddress).isMatch : false;
              const isBusy = (currentTeam?.activeTaskCount || 0) > 0;

              return (
                <form onSubmit={handleAssignInspectionSubmit} className="flex flex-col gap-3.5 text-xs overflow-y-auto pr-1 -mr-1">
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-slate-900 text-sm">{selectedIncident.title}</span>
                    <span className="text-slate-600 line-clamp-1">📍 {selectedIncident.address || 'Không rõ địa chỉ'}</span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block font-semibold text-slate-800 text-xs">Chọn đội khảo sát tiếp nhận *</label>
                      <span className="text-xs text-blue-700 font-medium bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">{candidateTeams.length} đội phù hợp</span>
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1 border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
                      {candidateTeams.map((team, idx) => {
                        const isSelected = inspectionTeamId === team.id;
                        const { distKm, etaMinutes, zoneResult, isDrivingRoute, score } = getTeamDistanceAndEta(team, selectedIncident);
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
                                    🏆 Gợi ý tốt nhất
                                  </span>
                                )}
                                {isRunnerUp && !isBest && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded-full">
                                    🥈 Gợi ý tiếp theo
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full" title="Điểm gợi ý dựa trên khoảng cách và số việc đang làm">
                                  🎯 {score} điểm
                                </span>
                                {zoneResult.isMatch ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                    <MapPin className="w-3 h-3 text-emerald-600" />
                                    Cùng khu vực ({zoneResult.districtLabel})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                                    <Globe className="w-3 h-3 text-slate-500" />
                                    {zoneResult.districtLabel}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                                  <Navigation className="w-3 h-3 text-blue-600" />
                                  {isDrivingRoute ? '🚗 Theo đường bộ: ' : '📍 '}Cách {distKm} km (~{etaMinutes} phút)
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
                                📍 Trụ sở: <span className="text-slate-700 font-medium">{team.baseAddress || team.zoneName || 'Chưa cập nhật'}</span>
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
                                  Quãng đường dự kiến: <strong>{distKm} km</strong>
                                </span>
                                {isDrivingRoute && (
                                  <span className="text-[10px] bg-blue-100 text-blue-800 font-semibold px-2 py-0.5 rounded-full border border-blue-200">
                                    Tuyến đường thực tế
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
                        <div className="font-semibold">Lưu ý: Đội này đang xử lý {currentTeam.activeTaskCount} việc khác</div>
                        <div className="text-slate-700 mt-0.5">
                          Bạn vẫn có thể giao thêm, công việc này sẽ được xếp vào hàng đợi để đội thực hiện lần lượt.
                        </div>
                      </div>
                    </div>
                  )}

                  {!isZoneMatch && currentTeam && (
                    <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 flex items-start gap-2.5 text-xs">
                      <Globe className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Điều động hỗ trợ từ khu vực khác</div>
                        <div className="text-blue-800 mt-0.5">
                          Đội này phụ trách <strong>{currentTeam.zoneName || 'khu vực khác'}</strong>, còn sự cố ở <strong>{selectedIncident.address}</strong>. Hệ thống vẫn cho phép điều động chéo khu vực.
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label className="block font-semibold mb-1 text-slate-700">Mức độ ưu tiên</label>
                      <select
                        value={inspectionPriority}
                        onChange={(e) => setInspectionPriority(e.target.value as Priority)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent cursor-pointer"
                      >
                        <option value="CRITICAL">Khẩn cấp</option>
                        <option value="HIGH">Cao</option>
                        <option value="NORMAL">Bình thường</option>
                        <option value="LOW">Thấp</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1 text-slate-700">Ghi chú cho đội khảo sát</label>
                      <textarea
                        rows={2}
                        value={inspectionNotes}
                        onChange={(e) => setInspectionNotes(e.target.value)}
                        placeholder="Nhắn nhủ đội khảo sát kiểm tra kỹ vị trí hoặc kích thước hư hỏng..."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setIsAssignInspectionModalOpen(false)}
                      className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
                    >
                      Giao khảo sát
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal Giao Thi Công Chuyên Trách (Giai đoạn 5) */}
      {isAssignConstructionModalOpen && selectedIncident && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                  <HardHat className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Giao việc cho đội thi công</h3>
                  <span className="font-mono text-xs text-emerald-700 font-medium">{selectedIncident.ticketCode}</span>
                </div>
              </div>
              <button
                onClick={() => setIsAssignConstructionModalOpen(false)}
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
                selectedIncident
              );
              const currentTeam = teams.find((t) => t.id === constructionTeamId) || candidateTeams[0];
              const isZoneMatch = currentTeam ? checkZoneMatch(selectedIncident.address, currentTeam.zoneName, currentTeam.corridor, currentTeam.baseAddress).isMatch : false;
              const isBusy = (currentTeam?.activeTaskCount || 0) > 0;

              return (
                <form onSubmit={handleAssignConstructionSubmit} className="flex flex-col gap-3 text-xs overflow-y-auto pr-1 -mr-1">
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-slate-900 text-sm">{selectedIncident.title}</span>
                    <span className="text-slate-600 line-clamp-1">📍 {selectedIncident.address || 'Không rõ địa chỉ'}</span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block font-semibold text-slate-800 text-xs">Chọn đội thi công *</label>
                      <span className="text-xs text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">{candidateTeams.length} đội phù hợp</span>
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1 border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
                      {candidateTeams.map((team, idx) => {
                        const isSelected = constructionTeamId === team.id;
                        const { distKm, etaMinutes, zoneResult, isDrivingRoute, score } = getTeamDistanceAndEta(team, selectedIncident);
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
                                    🏆 Gợi ý tốt nhất
                                  </span>
                                )}
                                {isRunnerUp && !isBest && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded-full">
                                    🥈 Gợi ý tiếp theo
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full" title="Điểm gợi ý dựa trên khoảng cách và số việc đang làm">
                                  🎯 {score} điểm
                                </span>
                                {zoneResult.isMatch ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                    <MapPin className="w-3 h-3 text-emerald-600" />
                                    Cùng khu vực ({zoneResult.districtLabel})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                                    <Globe className="w-3 h-3 text-slate-500" />
                                    {zoneResult.districtLabel}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                  <Navigation className="w-3 h-3 text-emerald-600" />
                                  {isDrivingRoute ? '🚗 Theo đường bộ: ' : '📍 '}Cách {distKm} km (~{etaMinutes} phút)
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
                                📍 Trụ sở: <span className="text-slate-700 font-medium">{team.baseAddress || team.zoneName || 'Chưa cập nhật'}</span>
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
                                  Quãng đường dự kiến: <strong>{distKm} km</strong>
                                </span>
                                {isDrivingRoute && (
                                  <span className="text-[10px] bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded-full border border-emerald-200">
                                    Tuyến đường thực tế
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
                        <div className="font-semibold">Lưu ý: Đội này đang xử lý {currentTeam.activeTaskCount} việc khác</div>
                        <div className="text-slate-700 mt-0.5">
                          Bạn vẫn có thể giao thêm, công việc này sẽ được xếp vào hàng đợi để đội thực hiện lần lượt.
                        </div>
                      </div>
                    </div>
                  )}

                  {!isZoneMatch && currentTeam && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2.5 text-xs">
                      <Globe className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Điều động hỗ trợ từ khu vực khác</div>
                        <div className="text-emerald-800 mt-0.5">
                          Đội <strong>{currentTeam.name}</strong> phụ trách <strong>{currentTeam.zoneName || currentTeam.corridor || 'khu vực khác'}</strong>, còn sự cố ở <strong>{selectedIncident.address}</strong>. Bạn đang điều động hỗ trợ chéo khu vực.
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Khối giải trình xử lý nhanh nếu bỏ qua khảo sát hiện trường */}
                  {!selectedIncident?.inspection && (
                    <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-300 text-xs flex flex-col gap-2 shadow-2xs">
                      <div className="flex items-center gap-2 text-amber-900 font-bold">
                        <Zap className="w-4 h-4 text-amber-600 fill-amber-500 shrink-0" />
                        <span>Xử lý nhanh (Bỏ qua bước khảo sát)</span>
                        <span className="ml-auto text-[10px] font-semibold bg-amber-200 text-amber-950 px-2 py-0.5 rounded-full border border-amber-300">
                          Cần ghi rõ lý do
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Sự cố này chưa qua bước khảo sát. Bạn vui lòng ghi ngắn gọn lý do cần sửa gấp ngay (tối thiểu 10 ký tự) để lưu hồ sơ.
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
                          placeholder="Ví dụ: Hư hỏng nặng trên đường đông xe, cần vá sửa ngay để đảm bảo an toàn cho người đi đường..."
                          className="w-full px-3 py-2 rounded-lg bg-white border border-amber-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700">Phương án sửa chữa *</label>
                    <textarea
                      rows={2}
                      value={workPlan}
                      required
                      onChange={(e) => setWorkPlan(e.target.value)}
                      placeholder="Ví dụ: Cào bóc 4cm, tưới nhựa dính bám 0.5kg/m2, thảm BTN C12.5 dày 5cm..."
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700">Hạn hoàn thành dự kiến</label>
                      <input
                        type="datetime-local"
                        value={plannedDeadline}
                        onChange={(e) => setPlannedDeadline(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700">Mức độ ưu tiên</label>
                      <select
                        value={constructionPriority}
                        onChange={(e) => setConstructionPriority(e.target.value as Priority)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent cursor-pointer"
                      >
                        <option value="CRITICAL">Khẩn cấp</option>
                        <option value="HIGH">Cao</option>
                        <option value="NORMAL">Bình thường</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700">Lưu ý an toàn & vật tư</label>
                    <textarea
                      rows={2}
                      value={safetyNotes}
                      onChange={(e) => setSafetyNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
                    />
                  </div>

                  <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setIsAssignConstructionModalOpen(false)}
                      className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition-colors shadow-sm cursor-pointer"
                    >
                      Giao thi công
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal Từ Chối Tiếp Nhận */}
      {isRejectModalOpen && selectedIncident && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-lg border border-slate-200 shadow-xl p-6 flex flex-col gap-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-rose-700">Từ chối phản ánh</h3>
                <span className="font-mono text-xs text-slate-500">{selectedIncident.ticketCode}</span>
              </div>
              <button
                onClick={() => setIsRejectModalOpen(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRejectSubmit} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1 text-slate-700">Lý do từ chối *</label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  required
                  placeholder="Nhập lý do rõ ràng, lịch sự để hệ thống gửi thông báo tới người dân..."
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-600 focus:border-transparent text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-700 transition-colors shadow-xs cursor-pointer"
                >
                  Xác nhận từ chối
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Yêu Cầu Khảo Sát Lại (Giai đoạn 5) */}
      {isRejectInspectionModalOpen && selectedIncident && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-lg border border-slate-200 shadow-xl p-6 flex flex-col gap-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-amber-800">Nhờ khảo sát lại</h3>
                  <span className="font-mono text-xs text-slate-500">{selectedIncident.ticketCode}</span>
                </div>
              </div>
              <button
                onClick={() => setIsRejectInspectionModalOpen(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRejectInspectionSubmit} className="flex flex-col gap-3 text-xs">
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-slate-700">
                <p className="font-medium text-amber-900 mb-0.5">Đề nghị kiểm tra hoặc bổ sung thông tin</p>
                <p className="text-[11px] text-slate-600">Sự cố sẽ chuyển lại trạng thái <strong>Đang khảo sát</strong> và gửi thông báo ngay tới đội phụ trách.</p>
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">Lý do cần khảo sát lại *</label>
                <textarea
                  rows={3}
                  value={inspectionRevisionReason}
                  onChange={(e) => setInspectionRevisionReason(e.target.value)}
                  required
                  placeholder="Ví dụ: Số đo độ sâu chưa rõ, nhờ đội kiểm tra lại bề rộng vết nứt..."
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-transparent text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsRejectInspectionModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingInspectionRevision}
                  className="px-4 py-1.5 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingInspectionRevision ? 'Đang gửi...' : 'Gửi yêu cầu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Yêu Cầu Thi Công Lại (Giai đoạn 7) */}
      {isReworkModalOpen && selectedIncident && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-lg border border-slate-200 shadow-xl p-6 flex flex-col gap-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-rose-800">Yêu cầu sửa chữa lại</h3>
                  <span className="font-mono text-xs text-slate-500">{selectedIncident.ticketCode}</span>
                </div>
              </div>
              <button
                onClick={() => setIsReworkModalOpen(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReworkSubmit} className="flex flex-col gap-3 text-xs">
              <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 text-slate-700">
                <p className="font-medium text-rose-900 mb-0.5">Chưa đạt yêu cầu nghiệm thu</p>
                <p className="text-[11px] text-slate-600">Sự cố sẽ chuyển về trạng thái <strong>Cần sửa lại</strong> để đội thi công quay lại khắc phục hoàn chỉnh.</p>
              </div>

              <div>
                <label className="block font-medium mb-1 text-slate-700">Nội dung cần sửa lại cho đội thi công *</label>
                <textarea
                  rows={3}
                  value={reworkInstructions}
                  onChange={(e) => setReworkInstructions(e.target.value)}
                  required
                  placeholder="Ví dụ: Mặt đường vá nhựa chưa êm, vẫn còn chỗ lún. Nhờ đội bù thêm nhựa và đầm lại cho phẳng..."
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-600 focus:border-transparent text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsReworkModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRework}
                  className="px-4 py-1.5 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-700 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingRework ? 'Đang gửi...' : 'Gửi yêu cầu sửa lại'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmSkipStepModal
        isOpen={Boolean(skipStepPrompt)}
        kind={skipStepPrompt?.kind ?? null}
        ticketCode={skipStepPrompt?.incident.ticketCode}
        currentStatus={skipStepPrompt?.incident.status}
        onCancel={() => setSkipStepPrompt(null)}
        onConfirm={() => {
          if (!skipStepPrompt) return;
          const { kind, incident } = skipStepPrompt;
          setSkipStepPrompt(null);
          if (kind === 'UNVERIFIED_INSPECTION') {
            openAssignInspectionModalDirect(incident);
          } else {
            openAssignConstructionModalDirect(incident);
          }
        }}
      />
    </div>
  );
};
