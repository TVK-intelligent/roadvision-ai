import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { incidentApi } from '../services/incidentApi';
import { Team, Staff, TeamType, TeamRequest, StaffCreateRequest, StaffUpdateRequest } from '../types';
import { useToast } from '../components/Toast';
import { MapPicker } from '../components/MapPicker';
import { NATIONAL_34_PROVINCES, Province34 } from '../data/national34Provinces';
import { forwardGeocodeAddress, reverseGeocodeAddress } from '../utils/geoAddress';
import { SelectDropdown } from '../components/SelectDropdown';
import { ProvinceSelectDropdown } from '../components/ProvinceSelectDropdown';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/Pagination';
import {
  Users,
  UserCheck,
  HardHat,
  Search,
  Filter,
  Plus,
  Edit2,
  Trash2,
  Phone,
  Mail,
  MapPin,
  Compass,
  Crosshair,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Briefcase,
  Shield,
  Crown,
  ChevronRight,
  Layers,
  Wrench,
  Truck,
  Check,
  X,
  RefreshCw,
  FolderOpen,
  Building2,
  Calendar,
  Lock,
  Video,
  Unlock,
  UserPlus,
  Eye,
  Clock,
  LogOut,
  Activity,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
} from 'lucide-react';

// Helper tách tên thực và tên đơn vị phụ trong ngoặc đơn
export const parseStaffName = (rawName?: string) => {
  if (!rawName) return { name: 'Chưa đặt tên', affiliation: null };
  const match = rawName.match(/^([^(]+)(?:\((.*)\))?$/);
  if (match) {
    const name = match[1].trim();
    const affiliation = match[2] ? match[2].trim() : null;
    return { name, affiliation };
  }
  return { name: rawName.trim(), affiliation: null };
};

// Helper kiểm tra tổ đội thuộc Tỉnh nào (Hỗ trợ cả tên đơn vị hợp nhất như Hà Nam, Nam Định, Ninh Bình -> Ninh Bình)
export const checkTeamBelongsToProvince = (team: Team, prov: Province34) => {
  const raw = `${team.name} ${team.corridor || ''} ${team.zoneName || ''} ${team.baseAddress || ''}`.toLowerCase();
  const provId = prov.id.toLowerCase();
  const shortName = prov.shortName.toLowerCase();
  if (raw.includes(provId) || raw.includes(shortName)) return true;
  if (prov.mergedFrom) {
    const parts = prov.mergedFrom.toLowerCase().split(/[,+-]+/).map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (p.length >= 3 && raw.includes(p)) return true;
    }
  }
  return false;
};


export const AdminTeamsPage: React.FC = () => {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'TEAMS' | 'STAFF'>('TEAMS');
  const [teams, setTeams] = useState<Team[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Bộ lọc Tổ đội: Tỉnh/Thành phố, Miền, Loại đội, Tìm kiếm
  const [selectedProvinceId, setSelectedProvinceId] = useState<string>('ALL');
  const [provinceRegionFilter, setProvinceRegionFilter] = useState<'ALL' | 'NORTH' | 'CENTRAL' | 'SOUTH'>('ALL');
  const [teamTypeFilter, setTeamTypeFilter] = useState<string>('ALL');
  const [teamSearch, setTeamSearch] = useState<string>('');
  const [viewingTasksTeam, setViewingTasksTeam] = useState<Team | null>(null);

  // Bộ lọc Nhân viên: Tỉnh/Thành phố, Miền, Tổ đội / Tự do, Tìm kiếm
  const [staffProvinceFilter, setStaffProvinceFilter] = useState<string>('ALL');
  const [staffRegionFilter, setStaffRegionFilter] = useState<'ALL' | 'NORTH' | 'CENTRAL' | 'SOUTH'>('ALL');
  const [staffTeamFilter, setStaffTeamFilter] = useState<string>('ALL');
  const [staffSearch, setStaffSearch] = useState<string>('');
  const [teamsDisplayMode, setTeamsDisplayMode] = useState<'GROUPED' | 'CARDS' | 'TABLE'>('GROUPED');
  const [teamPage, setTeamPage] = useState<number>(0);
  const [teamPageSize, setTeamPageSize] = useState<number>(12);
  const [staffPage, setStaffPage] = useState<number>(0);
  const [staffPageSize, setStaffPageSize] = useState<number>(10);
  const [showEmptyProvinces, setShowEmptyProvinces] = useState<boolean>(false);
  const [collapsedProvinces, setCollapsedProvinces] = useState<Record<string, boolean>>({});
  const [isTeamModalOpen, setIsTeamModalOpen] = useState<boolean>(false);

  const toggleProvinceCollapse = (provId: string) => {
    setCollapsedProvinces((prev) => ({ ...prev, [provId]: !prev[provId] }));
  };
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [addressSearchQuery, setAddressSearchQuery] = useState<string>("");
  const [isSearchingAddress, setIsSearchingAddress] = useState<boolean>(false);
  const [teamFormData, setTeamFormData] = useState<TeamRequest>({
    name: '',
    teamType: 'CONSTRUCTION',
    corridor: '',
    zoneName: '',
    description: '',
    baseAddress: "",
    baseLatitude: 16.0712,
    baseLongitude: 108.2205,
    leaderId: undefined,
    memberIds: [],
  });

  // Quản lý thành viên tổ đội Modal
  const [managingMembersTeam, setManagingMembersTeam] = useState<Team | null>(null);
  const [selectedStaffToAdd, setSelectedStaffToAdd] = useState<string>('');
  const [staffToAddInTeamForm, setStaffToAddInTeamForm] = useState<string>('');

  // Danh sách nhân sự kỹ thuật tự do (chưa gán vào tổ đội nào)
  const unassignedStaff = useMemo(() => {
    return staffList.filter((s) => !s.teamId);
  }, [staffList]);

  // Nhân sự tự do thuộc cùng Tỉnh / Thành phố của tổ đội đang quản lý thành viên
  const unassignedStaffInManagingTeamProvince = useMemo(() => {
    if (!managingMembersTeam) return [];
    let prov = NATIONAL_34_PROVINCES.find((p) => p.id === managingMembersTeam.corridor);
    if (!prov) {
      prov = NATIONAL_34_PROVINCES.find((p) => checkTeamBelongsToProvince(managingMembersTeam, p));
    }
    return unassignedStaff.filter((s) => {
      if (prov && s.corridor === prov.id) return true;
      if (prov && s.zoneName && s.zoneName.toLowerCase().includes(prov.shortName.toLowerCase())) return true;
      if (prov && s.fullName && s.fullName.toLowerCase().includes(prov.shortName.toLowerCase())) return true;
      return false;
    });
  }, [managingMembersTeam, unassignedStaff]);

  // Nhân sự tự do các khu vực khác
  const otherUnassignedStaff = useMemo(() => {
    return unassignedStaff.filter(
      (s) => !unassignedStaffInManagingTeamProvince.some((local) => local.id === s.id)
    );
  }, [unassignedStaff, unassignedStaffInManagingTeamProvince]);

  // Danh sách nhân sự đủ điều kiện làm Tổ trưởng (Chỉ gồm thành viên của tổ đội này + nhân sự tự do, KHÔNG kéo nhân sự tổ khác)
  const eligibleLeaders = useMemo(() => {
    if (editingTeam) {
      // 1. Các thành viên hiện tại của tổ đội
      const currentTeamMembers = (editingTeam.members || []).map((m) => {
        const parsed = parseStaffName(m.fullName);
        return { id: m.id, name: parsed.name, email: m.email, isCurrentMember: true };
      });
      // 2. Các nhân sự tự do (chưa có tổ đội)
      const freeStaff = unassignedStaff
        .filter((s) => !currentTeamMembers.some((m) => m.id === s.id))
        .map((s) => {
          const parsed = parseStaffName(s.fullName);
          return { id: s.id, name: '[Chưa vào đội] ' + parsed.name, email: s.email, isCurrentMember: false };
        });
      return [...currentTeamMembers, ...freeStaff];
    }
    // Khi tạo mới tổ đội: Chỉ nhân sự tự do mới được chỉ định làm tổ trưởng
    return unassignedStaff.map((s) => {
      const parsed = parseStaffName(s.fullName);
      return { id: s.id, name: parsed.name, email: s.email, isCurrentMember: false };
    });
  }, [editingTeam, unassignedStaff]);

  const [isStaffModalOpen, setIsStaffModalOpen] = useState<boolean>(false);
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [staffFormData, setStaffFormData] = useState<{
    fullName: string;
    email: string;
    phone: string;
    password?: string;
    specialization: string;
    corridor?: string;
    zoneName?: string;
    teamId?: number;
    isTeamLeader: boolean;
  }>({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    specialization: '',
    corridor: 'HANOI',
    zoneName: 'TP. Hà Nội',
    teamId: undefined,
    isTeamLeader: false,
  });

  // Danh sách tổ đội thuộc Tỉnh đang được chọn trong Form Nhân Viên
  const teamsInSelectedProvince = useMemo(() => {
    if (!staffFormData.corridor) return teams;
    const prov = NATIONAL_34_PROVINCES.find((p) => p.id === staffFormData.corridor);
    if (!prov) return teams;
    return teams.filter((t) => checkTeamBelongsToProvince(t, prov));
  }, [teams, staffFormData.corridor]);

  const [submitting, setSubmitting] = useState<boolean>(false);

  // Load initial data
  const fetchData = async () => {
    setLoading(true);
    try {
      const [teamsRes, staffRes] = await Promise.all([
        incidentApi.getTeams(),
        incidentApi.getStaffDetailedList(),
      ]);
      setTeams(teamsRes.data || []);
      setStaffList(staffRes.data || []);
    } catch (error) {
      console.error('Failed to load teams & staff data', error);
      toast.error('Không thể tải danh sách tổ đội và nhân sự lúc này', 'Chưa tải được dữ liệu');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);


  // Tra cứu Tỉnh/Thành phố hiện tại trong danh mục 34 Tỉnh/Thành Quốc gia
  const currentProvince = useMemo(() => {
    return NATIONAL_34_PROVINCES.find((p) => p.id === selectedProvinceId) || NATIONAL_34_PROVINCES[3]; // Mặc định Đà Nẵng
  }, [selectedProvinceId]);

  // Danh sách 34 Tỉnh/Thành lọc theo Miền cho tab Tổ đội
  const filteredProvinces = useMemo(() => {
    if (provinceRegionFilter === 'ALL') return NATIONAL_34_PROVINCES;
    return NATIONAL_34_PROVINCES.filter((p) => p.region === provinceRegionFilter);
  }, [provinceRegionFilter]);

  // Danh sách 34 Tỉnh/Thành lọc theo Miền cho tab Nhân viên
  const filteredStaffProvinces = useMemo(() => {
    if (staffRegionFilter === 'ALL') return NATIONAL_34_PROVINCES;
    return NATIONAL_34_PROVINCES.filter((p) => p.region === staffRegionFilter);
  }, [staffRegionFilter]);

  // Mở modal tạo tổ đội mới tại Tỉnh
  const handleOpenCreateTeamForProvince = (prov: Province34) => {
    setEditingTeam(null);
    const defaultAddr = prov.defaultAddress || `Trụ sở đội bảo trì giao thông, ${prov.name}`;
    setAddressSearchQuery(defaultAddr);
    setTeamFormData({
      name: `Đội bảo trì - ${prov.shortName}`,
      teamType: 'INSPECTION',
      corridor: prov.id,
      zoneName: prov.name,
      description: `Phụ trách kiểm tra và sửa chữa đường bộ tại ${prov.name}`,
      baseAddress: defaultAddr,
      baseLatitude: prov.center[0],
      baseLongitude: prov.center[1],
      leaderId: undefined,
      memberIds: [],
    });
    setIsTeamModalOpen(true);
  };

  // Danh sách tổ đội sau khi lọc theo: Tỉnh/Thành phố, Loại đội, Từ khóa tìm kiếm
  const filteredTeams = useMemo(() => {
    return teams.filter((t) => {
      // 1. Lọc theo Tỉnh / Thành phố
      if (selectedProvinceId !== 'ALL') {
        const prov = NATIONAL_34_PROVINCES.find((p) => p.id === selectedProvinceId);
        if (prov && !checkTeamBelongsToProvince(t, prov)) return false;
      } else if (provinceRegionFilter !== 'ALL') {
        const provsInRegion = NATIONAL_34_PROVINCES.filter((p) => p.region === provinceRegionFilter);
        const belongsToRegion = provsInRegion.some((prov) => checkTeamBelongsToProvince(t, prov));
        if (!belongsToRegion) return false;
      }

      // 2. Lọc theo Loại tổ đội
      if (teamTypeFilter !== 'ALL' && t.teamType !== teamTypeFilter) return false;

      // 3. Tìm kiếm theo Tên đội, Tuyến, Trụ sở, Tổ trưởng
      const query = teamSearch.toLowerCase().trim();
      if (query) {
        const matchName = t.name.toLowerCase().includes(query);
        const matchCorridor = t.corridor && t.corridor.toLowerCase().includes(query);
        const matchZone = t.zoneName && t.zoneName.toLowerCase().includes(query);
        const matchLeader = t.leaderName && t.leaderName.toLowerCase().includes(query);
        const matchBase = t.baseAddress && t.baseAddress.toLowerCase().includes(query);
        if (!matchName && !matchCorridor && !matchZone && !matchLeader && !matchBase) return false;
      }

      return true;
    });
  }, [teams, selectedProvinceId, provinceRegionFilter, teamTypeFilter, teamSearch]);

  // Danh sách nhân viên sau khi lọc theo: Tỉnh/Thành phố, Tổ đội, Từ khóa tìm kiếm
  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      const team = s.teamId ? teams.find((t) => t.id === s.teamId) : null;

      // 1. Lọc theo Tỉnh / Thành phố
      if (staffProvinceFilter !== 'ALL') {
        const prov = NATIONAL_34_PROVINCES.find((p) => p.id === staffProvinceFilter);
        const matchesByTeam = team && prov && checkTeamBelongsToProvince(team, prov);
        const matchesByCorridor = s.corridor === staffProvinceFilter;
        const matchesByName = prov && (
          (s.zoneName && s.zoneName.toLowerCase().includes(prov.shortName.toLowerCase())) ||
          (s.fullName && s.fullName.toLowerCase().includes(prov.shortName.toLowerCase()))
        );

        if (!matchesByTeam && !matchesByCorridor && !matchesByName) return false;
      } else if (staffRegionFilter !== 'ALL') {
        const provsInRegion = NATIONAL_34_PROVINCES.filter((p) => p.region === staffRegionFilter);
        const matchesByTeam = team && provsInRegion.some((prov) => checkTeamBelongsToProvince(team, prov));
        const matchesByCorridor = provsInRegion.some((p) => p.id === s.corridor);
        const matchesByName = provsInRegion.some((prov) =>
          (s.zoneName && s.zoneName.toLowerCase().includes(prov.shortName.toLowerCase())) ||
          (s.fullName && s.fullName.toLowerCase().includes(prov.shortName.toLowerCase()))
        );

        if (!matchesByTeam && !matchesByCorridor && !matchesByName) return false;
      }

      // 2. Lọc theo Tổ đội (Tất cả / Chưa phân đội / Đội cụ thể)
      if (staffTeamFilter === 'UNASSIGNED' && s.teamId) return false;
      if (staffTeamFilter !== 'ALL' && staffTeamFilter !== 'UNASSIGNED' && s.teamId?.toString() !== staffTeamFilter) return false;

      // 3. Tìm kiếm theo Tên, Email, SĐT, Tên tổ đội, Địa bàn
      const query = staffSearch.toLowerCase().trim();
      if (query) {
        const matchName = s.fullName.toLowerCase().includes(query);
        const matchEmail = s.email.toLowerCase().includes(query);
        const matchPhone = s.phone && s.phone.includes(query);
        const matchTeam = s.teamName && s.teamName.toLowerCase().includes(query);
        const matchZone = s.zoneName && s.zoneName.toLowerCase().includes(query);
        if (!matchName && !matchEmail && !matchPhone && !matchTeam && !matchZone) return false;
      }

      return true;
    });
  }, [staffList, teams, staffProvinceFilter, staffRegionFilter, staffTeamFilter, staffSearch]);

  useEffect(() => {
    setTeamPage(0);
  }, [selectedProvinceId, provinceRegionFilter, teamTypeFilter, teamSearch, teamsDisplayMode]);

  useEffect(() => {
    setStaffPage(0);
  }, [staffProvinceFilter, staffRegionFilter, staffTeamFilter, staffSearch]);

  const paginatedTeams = useMemo(() => {
    const start = teamPage * teamPageSize;
    return filteredTeams.slice(start, start + teamPageSize);
  }, [filteredTeams, teamPage, teamPageSize]);

  const paginatedStaff = useMemo(() => {
    const start = staffPage * staffPageSize;
    return filteredStaff.slice(start, start + staffPageSize);
  }, [filteredStaff, staffPage, staffPageSize]);

  // KPI counts
  const kpiStats = useMemo(() => {
    const totalTeams = teams.length;
    const patrolTeams = teams.filter((t) => t.teamType === 'PATROL').length;
    const inspectionTeams = teams.filter((t) => t.teamType === 'INSPECTION').length;
    const constructionTeams = teams.filter((t) => t.teamType === 'CONSTRUCTION').length;
    const emergencyTeams = teams.filter((t) => t.teamType === 'EMERGENCY').length;
    const totalStaff = staffList.length;
    const activeStaff = staffList.filter((s) => s.isActive).length;
    const assignedStaff = staffList.filter((s) => s.teamId).length;
    const unassignedCount = staffList.filter((s) => !s.teamId).length;

    // Năng lực & Trạng thái thời gian thực
    const readyTeams = teams.filter((t) => t.isActive && (!t.activeTaskCount || t.activeTaskCount === 0)).length;
    const busyTeams = teams.filter((t) => t.isActive && (t.activeTaskCount || 0) > 0 && (t.activeTaskCount || 0) < 3).length;
    const overloadedTeams = teams.filter((t) => t.isActive && (t.activeTaskCount || 0) >= 3).length;
    const inactiveTeams = teams.filter((t) => !t.isActive).length;

    return {
      totalTeams,
      patrolTeams,
      inspectionTeams,
      constructionTeams,
      emergencyTeams,
      totalStaff,
      activeStaff,
      assignedStaff,
      unassignedCount,
      readyTeams,
      busyTeams,
      overloadedTeams,
      inactiveTeams,
    };
  }, [teams, staffList]);

  // Helper for Team Type badges (Enterprise SaaS: restrained 90/10, rounded 4px, 1-line)
  const renderTeamTypeBadge = (type: TeamType) => {
    switch (type) {
      case 'PATROL':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
            <Video className="w-3 h-3 text-slate-500" strokeWidth={1.5} />
            <span>Tuần tra</span>
          </span>
        );
      case 'INSPECTION':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
            <Compass className="w-3 h-3 text-blue-600" strokeWidth={1.5} />
            <span>Khảo sát</span>
          </span>
        );
      case 'CONSTRUCTION':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
            <HardHat className="w-3 h-3 text-amber-600" strokeWidth={1.5} />
            <span>Thi công</span>
          </span>
        );
      case 'EMERGENCY':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
            <AlertTriangle className="w-3 h-3 text-rose-600" strokeWidth={1.5} />
            <span>Cơ động 24/7</span>
          </span>
        );
    }
  };

  // Open Create Team Modal
  const handleOpenCreateTeam = () => {
    setEditingTeam(null);
    const defaultProvId = selectedProvinceId !== 'ALL'
      ? selectedProvinceId
      : (provinceRegionFilter !== 'ALL' ? (filteredProvinces[0]?.id || 'HANOI') : 'HANOI');
    const prov = NATIONAL_34_PROVINCES.find((p) => p.id === defaultProvId);
    const defaultAddr = prov?.defaultAddress || 'Trụ sở đội quản lý đường bộ';
    const defaultLat = prov?.center[0] || 21.0285;
    const defaultLng = prov?.center[1] || 105.8542;

    setTeamFormData({
      name: '',
      teamType: 'CONSTRUCTION',
      corridor: defaultProvId,
      zoneName: prov?.name || 'TP. Hà Nội',
      description: '',
      baseAddress: defaultAddr,
      baseLatitude: defaultLat,
      baseLongitude: defaultLng,
      leaderId: undefined,
      memberIds: [],
    });
    setAddressSearchQuery(defaultAddr);
    setIsTeamModalOpen(true);
  };

  // Open Edit Team Modal
  const handleOpenEditTeam = (team: Team) => {
    setEditingTeam(team);
    // Tự động nhận diện Tỉnh/Thành chuẩn từ corridor, zoneName hoặc tên đội
    let resolvedProv = NATIONAL_34_PROVINCES.find((p) => p.id === team.corridor);
    if (!resolvedProv) {
      resolvedProv = NATIONAL_34_PROVINCES.find((p) => checkTeamBelongsToProvince(team, p));
    }
    const defaultProv = resolvedProv || NATIONAL_34_PROVINCES.find((p) => p.id === 'HANOI') || NATIONAL_34_PROVINCES[0];

    // Lấy địa chỉ cũ, nếu chưa có thì lấy địa chỉ mặc định của Tỉnh/Thành phố
    const currentAddress = team.baseAddress && team.baseAddress.trim()
      ? team.baseAddress
      : (defaultProv.defaultAddress || `Trụ sở Đội Bảo trì, ${defaultProv.name}`);

    // Lấy tọa độ cũ, nếu chưa có thì lấy tọa độ trung tâm của Tỉnh/Thành phố
    const currentLat = (team.baseLatitude && team.baseLatitude !== 0)
      ? team.baseLatitude
      : defaultProv.center[0];
    const currentLng = (team.baseLongitude && team.baseLongitude !== 0)
      ? team.baseLongitude
      : defaultProv.center[1];

    setTeamFormData({
      name: team.name,
      teamType: team.teamType,
      corridor: resolvedProv?.id || team.corridor || defaultProv.id,
      zoneName: resolvedProv?.name || team.zoneName || defaultProv.name,
      description: team.description || '',
      baseAddress: currentAddress,
      baseLatitude: currentLat,
      baseLongitude: currentLng,
      leaderId: team.leaderId,
      memberIds: (team.members || []).map((m) => m.id),
    });
    setAddressSearchQuery(currentAddress);
    setIsTeamModalOpen(true);
  };

  // Open Member Management Modal
  const handleOpenManageMembers = (team: Team) => {
    const currentTeam = teams.find((t) => t.id === team.id) || team;
    setManagingMembersTeam(currentTeam);
    setSelectedStaffToAdd('');
  };

  // Thêm nhân viên vào tổ đội
  const handleAddMemberToTeam = async (staffIdParam?: number) => {
    if (!managingMembersTeam) return;
    const targetStaffId = staffIdParam || (selectedStaffToAdd ? Number(selectedStaffToAdd) : undefined);
    if (!targetStaffId) {
      toast.warning('Vui lòng chọn nhân viên cần thêm vào đội');
      return;
    }

    setSubmitting(true);
    try {
      const res = await incidentApi.addMemberToTeam(managingMembersTeam.id, targetStaffId);
      const updated = res.data;
      setTeams((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setManagingMembersTeam(updated);
      setSelectedStaffToAdd('');
      toast.success(`Đã thêm nhân viên vào đội ${updated.name}`);
      const staffRes = await incidentApi.getStaffDetailedList();
      setStaffList(staffRes.data || []);
    } catch (error: any) {
      console.error(error);
      toast.error(error.response?.data?.message || 'Không thể thêm nhân viên vào đội lúc này');
    } finally {
      setSubmitting(false);
    }
  };

  // Gỡ nhân viên ra khỏi tổ đội (trở thành nhân sự chưa vào đội)
  const handleRemoveMemberFromTeam = async (staffId: number, staffName: string) => {
    if (!managingMembersTeam) return;
    if (
      !window.confirm(
        `Bạn muốn chuyển "${staffName}" ra khỏi đội "${managingMembersTeam.name}"?\nNhân viên này sẽ chuyển về trạng thái chưa phân đội và có thể thêm vào đội khác.`
      )
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await incidentApi.removeMemberFromTeam(managingMembersTeam.id, staffId);
      const updated = res.data;
      setTeams((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setManagingMembersTeam(updated);
      toast.success(`Đã chuyển "${staffName}" ra khỏi đội`);
      const staffRes = await incidentApi.getStaffDetailedList();
      setStaffList(staffRes.data || []);
    } catch (error: any) {
      console.error(error);
      toast.error(error.response?.data?.message || 'Không thể chuyển nhân viên ra khỏi đội lúc này');
    } finally {
      setSubmitting(false);
    }
  };

  // Chỉ định một thành viên làm Tổ trưởng
  const handleSetTeamLeader = async (staffId: number, staffName: string) => {
    if (!managingMembersTeam) return;
    if (
      !window.confirm(
        `Bạn muốn chọn "${staffName}" làm đội trưởng của "${managingMembersTeam.name}"?`
      )
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await incidentApi.setTeamLeader(managingMembersTeam.id, staffId);
      const updated = res.data;
      setTeams((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setManagingMembersTeam(updated);
      toast.success(`Đã chọn "${staffName}" làm đội trưởng`);
      const staffRes = await incidentApi.getStaffDetailedList();
      setStaffList(staffRes.data || []);
    } catch (error: any) {
      console.error(error);
      toast.error(error.response?.data?.message || 'Chưa thể đổi đội trưởng lúc này');
    } finally {
      setSubmitting(false);
    }
  };


  const handleTeamBaseLocationChange = async (lat: number, lng: number) => {
    const latFixed = Number(lat.toFixed(6));
    const lngFixed = Number(lng.toFixed(6));
    setTeamFormData((prev) => ({
      ...prev,
      baseLatitude: latFixed,
      baseLongitude: lngFixed,
    }));
    try {
      const addr = await reverseGeocodeAddress(lat, lng);
      if (addr) {
        setTeamFormData((prev) => ({
          ...prev,
          baseAddress: addr,
          zoneName: addr.includes(',') ? addr.split(',').slice(-2).join(',').trim() : prev.zoneName,
        }));
        // ĐỒNG BỘ 2 CHIỀU: Tự động cập nhật thanh tìm kiếm & định vị theo điểm click
        setAddressSearchQuery(addr);
      }
    } catch (err) {
      console.warn('Reverse geocode error:', err);
    }
  };

  const handleSearchBaseAddress = async () => {
    const trimmed = addressSearchQuery.trim();
    if (!trimmed) return;

    // Nếu người dùng vừa click trên map và ô input đang chứa địa chỉ đã chọn -> Xác nhận vị trí luôn
    if (teamFormData.baseAddress && trimmed === teamFormData.baseAddress.trim() && teamFormData.baseLatitude && teamFormData.baseLongitude) {
      toast.success('Đã chọn vị trí trụ sở trên bản đồ');
      return;
    }

    setIsSearchingAddress(true);
    try {
      const result = await forwardGeocodeAddress(trimmed);
      if (result) {
        const latFixed = Number(result.lat.toFixed(6));
        const lngFixed = Number(result.lng.toFixed(6));
        setTeamFormData((prev) => ({
          ...prev,
          baseLatitude: latFixed,
          baseLongitude: lngFixed,
          baseAddress: result.displayName,
          zoneName: result.displayName.includes(',') ? result.displayName.split(',').slice(-2).join(',').trim() : prev.zoneName,
        }));
        setAddressSearchQuery(result.displayName);
        toast.success('Đã tìm thấy vị trí trụ sở');
      } else {
        toast.warning('Không tìm thấy địa chỉ này trên bản đồ');
      }
    } catch (err) {
      toast.error('Chưa thể tra cứu địa chỉ lúc này');
    } finally {
      setIsSearchingAddress(false);
    }
  };

  const handleGetMyLocation = () => {
    if (!navigator.geolocation) {
      toast.warning('Trình duyệt của bạn chưa hỗ trợ định vị');
      return;
    }
    toast.info('Đang lấy vị trí hiện tại của bạn...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        handleTeamBaseLocationChange(pos.coords.latitude, pos.coords.longitude);
        toast.success('Đã lấy vị trí hiện tại thành công');
      },
      (err) => {
        console.warn(err);
        toast.warning('Chưa lấy được vị trí hiện tại');
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // Submit Team Form
  const handleSubmitTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamFormData.name.trim()) {
      toast.warning('Vui lòng nhập tên đội');
      return;
    }
    setSubmitting(true);
    try {
      if (editingTeam) {
        await incidentApi.updateTeam(editingTeam.id, teamFormData);
        toast.success(`Đã cập nhật đội: ${teamFormData.name}`);
      } else {
        await incidentApi.createTeam(teamFormData);
        toast.success(`Đã tạo đội mới: ${teamFormData.name}`);
      }
      setIsTeamModalOpen(false);
      fetchData();
    } catch (error: any) {
      console.error(error);
      toast.error(error.response?.data?.message || 'Chưa thể lưu thông tin đội lúc này');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Team
  const handleDeleteTeam = async (team: Team) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa đội "${team.name}"? Các thành viên trong đội sẽ chuyển về trạng thái chưa phân đội.`
      )
    ) {
      return;
    }
    try {
      await incidentApi.deleteTeam(team.id);
      toast.success(`Đã xóa đội: ${team.name}`);
      fetchData();
    } catch (error: any) {
      console.error(error);
      toast.error(error.response?.data?.message || 'Chưa thể xóa đội lúc này');
    }
  };

  // Open Create Staff Modal
  const handleOpenCreateStaff = () => {
    setEditingStaff(null);
    const defaultProv = staffProvinceFilter !== 'ALL'
      ? staffProvinceFilter
      : (provinceRegionFilter !== 'ALL' ? (filteredProvinces[0]?.id || 'HANOI') : 'HANOI');
    const provObj = NATIONAL_34_PROVINCES.find((p) => p.id === defaultProv);
    setStaffFormData({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      specialization: '',
      corridor: defaultProv,
      zoneName: provObj ? provObj.name : 'TP. Hà Nội',
      teamId: undefined,
      isTeamLeader: false,
    });
    setIsStaffModalOpen(true);
  };

  // Open Edit Staff Modal
  const handleOpenEditStaff = (staff: Staff) => {
    setEditingStaff(staff);
    const staffTeam = staff.teamId ? teams.find((t) => t.id === staff.teamId) : null;
    let provObj = staff.corridor ? NATIONAL_34_PROVINCES.find((p) => p.id === staff.corridor) : null;
    if (!provObj && staffTeam) {
      provObj = NATIONAL_34_PROVINCES.find((p) => p.id === staffTeam.corridor)
        || NATIONAL_34_PROVINCES.find((p) => checkTeamBelongsToProvince(staffTeam, p));
    }
    if (!provObj && staff.zoneName) {
      provObj = NATIONAL_34_PROVINCES.find((p) => staff.zoneName?.toLowerCase().includes(p.shortName.toLowerCase()));
    }
    if (!provObj) {
      provObj = NATIONAL_34_PROVINCES.find((p) => p.id === 'HANOI') || NATIONAL_34_PROVINCES[0];
    }
    const provId = provObj.id;
    setStaffFormData({
      fullName: staff.fullName,
      email: staff.email,
      phone: staff.phone || '',
      password: '',
      specialization: staff.specialization || '',
      corridor: provId,
      zoneName: provObj.name,
      teamId: staff.teamId,
      isTeamLeader: staff.isTeamLeader,
    });
    setIsStaffModalOpen(true);
  };

  // Submit Staff Form
  const handleSubmitStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffFormData.fullName.trim()) {
      toast.warning('Vui lòng nhập họ và tên nhân viên');
      return;
    }
    if (!editingStaff && !staffFormData.email.trim()) {
      toast.warning('Vui lòng nhập email đăng nhập');
      return;
    }

    setSubmitting(true);
    try {
      if (editingStaff) {
        const payload: StaffUpdateRequest = {
          fullName: staffFormData.fullName,
          phone: staffFormData.phone,
          specialization: staffFormData.specialization,
          corridor: staffFormData.corridor,
          zoneName: staffFormData.zoneName,
          teamId: staffFormData.teamId || undefined,
          isTeamLeader: staffFormData.isTeamLeader,
          ...(staffFormData.password ? { password: staffFormData.password } : {}),
        };
        await incidentApi.updateStaff(editingStaff.id, payload);
        toast.success(`Đã cập nhật nhân viên: ${staffFormData.fullName}`);
      } else {
        const payload: StaffCreateRequest = {
          fullName: staffFormData.fullName,
          email: staffFormData.email,
          phone: staffFormData.phone,
          password: staffFormData.password || '12345678',
          specialization: staffFormData.specialization,
          corridor: staffFormData.corridor,
          zoneName: staffFormData.zoneName,
          teamId: staffFormData.teamId || undefined,
          isTeamLeader: staffFormData.isTeamLeader,
        };
        await incidentApi.createStaff(payload);
        toast.success(`Đã thêm nhân viên: ${staffFormData.fullName} (Mật khẩu: ${payload.password})`);
      }
      setIsStaffModalOpen(false);
      fetchData();
    } catch (error: any) {
      console.error(error);
      toast.error(error.response?.data?.message || 'Chưa thể lưu thông tin nhân viên lúc này');
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle Staff status (active/locked)
  const handleToggleStaffStatus = async (staff: Staff) => {
    const actionText = staff.isActive ? 'khóa' : 'mở khóa';
    if (!window.confirm(`Bạn có chắc muốn ${actionText} tài khoản của ${staff.fullName}?`)) {
      return;
    }
    try {
      await incidentApi.toggleStaffStatus(staff.id);
      toast.success(`Đã ${actionText} tài khoản nhân viên thành công`);
      fetchData();
    } catch (error: any) {
      console.error(error);
      toast.error('Không thể thay đổi trạng thái tài khoản');
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-24">
      {/* 1. HEADER BANNER ĐỒNG BỘ */}
      <PageHeader
        eyebrow="Quản lý đội ngũ hiện trường"
        eyebrowIcon={<Users className="w-4 h-4 text-sky-600" />}
        eyebrowClassName="text-sky-700"
        title="Quản lý tổ đội & nhân viên"
        description="Sắp xếp các đội khảo sát, thi công sửa chữa và quản lý danh sách nhân viên theo từng tỉnh thành."
        rightContent={
          <>
            <button
              type="button"
              onClick={fetchData}
              title="Làm mới dữ liệu"
              className="p-2 bg-white hover:bg-slate-50 text-slate-600 rounded-lg border border-slate-300 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {activeTab === 'TEAMS' ? (
              <button
                type="button"
                onClick={handleOpenCreateTeam}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm tổ đội mới</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenCreateStaff}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Thêm nhân viên mới</span>
              </button>
            )}
          </>
        }
      />

      {/* 2. CÁC THẺ KPI TỔNG QUAN (5 THẺ ENTERPRISE SAAS ĐỒNG NHẤT 3 TẦNG) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Card 1: Tổng số đội */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-slate-400 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Tổng số tổ đội</span>
            <Building2 className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-xl xl:text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {kpiStats.totalTeams} đội
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums truncate">
            {kpiStats.assignedStaff}/{kpiStats.totalStaff} nhân sự đã vào đội
          </div>
        </div>

        {/* Card 2: Độ phủ địa bàn toàn quốc */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-emerald-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Phủ sóng toàn quốc</span>
            <MapPin className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-xl xl:text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            34 / 34 tỉnh
          </div>
          <div className="text-xs text-slate-500 mt-1.5 truncate">
            Mỗi tỉnh 4 Khảo sát + 4 Thi công
          </div>
        </div>

        {/* Card 3: Đội Khảo sát */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-blue-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Đội khảo sát</span>
            <Compass className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-xl xl:text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {kpiStats.inspectionTeams} đội
          </div>
          <div className="text-xs text-slate-500 mt-1.5 truncate">
            Kiểm tra thực tế &amp; đo đạc
          </div>
        </div>

        {/* Card 4: Đội Thi công */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-amber-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Đội thi công</span>
            <HardHat className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-xl xl:text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {kpiStats.constructionTeams} đội
          </div>
          <div className="text-xs text-slate-500 mt-1.5 truncate">
            Vá đường &amp; khắc phục hư hỏng
          </div>
        </div>

        {/* Card 5: Cơ động khẩn cấp */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-rose-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Đội cơ động 24/7</span>
            <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-xl xl:text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {kpiStats.emergencyTeams} đội
          </div>
          <div className="text-xs text-slate-500 mt-1.5 truncate">
            Xử lý cây đổ, ngập úng gấp
          </div>
        </div>
      </div>

      {/* 3. TABS + FILTER GỘP CHUNG 1 KHỐI HEADER THỐNG NHẤT */}
      <div className="flex border-b border-slate-200 bg-white px-4 rounded-t-lg border-t border-l border-r">
        <button
          onClick={() => setActiveTab('TEAMS')}
          className={`flex items-center gap-2 py-3 px-4 font-semibold text-xs border-b-2 transition-colors cursor-pointer ${
            activeTab === 'TEAMS'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" strokeWidth={1.5} />
          <span className="tabular-nums">Danh sách tổ đội ({teams.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('STAFF')}
          className={`flex items-center gap-2 py-3 px-4 font-semibold text-xs border-b-2 transition-colors cursor-pointer ${
            activeTab === 'STAFF'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" strokeWidth={1.5} />
          <span className="tabular-nums">Danh sách nhân viên ({staffList.length})</span>
        </button>
      </div>

      {/* 4. NỘI DUNG TAB 1: QUẢN LÝ TỔ ĐỘI THEO TỈNH THÀNH & TRỤ SỞ BẢN ĐỒ GIS */}
      {activeTab === 'TEAMS' && (
        <div className="flex flex-col gap-4 -mt-5">
          {/* Thanh Filter dính liền khối Tab ở trên */}
          <div className="bg-white p-4 rounded-b-lg border-x border-b border-slate-200 flex flex-col gap-3">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 text-xs">
              {/* Dãy bộ lọc chính bên trái: Khu vực (Miền), Tỉnh/Thành phố, Loại tổ đội, Tìm kiếm */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 flex-1">
                {/* 1. Chọn Miền / Khu vực (Select Miền) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Khu vực
                  </label>
                  <SelectDropdown
                    value={provinceRegionFilter}
                    onChange={(val) => {
                      setProvinceRegionFilter(val as any);
                      setSelectedProvinceId('ALL');
                    }}
                    options={[
                      { value: 'ALL', label: 'Toàn quốc' },
                      { value: 'NORTH', label: 'Miền Bắc' },
                      { value: 'CENTRAL', label: 'Miền Trung' },
                      { value: 'SOUTH', label: 'Miền Nam' },
                    ]}
                  />
                </div>

                {/* 2. Chọn Tỉnh / Thành phố */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tỉnh / Thành phố
                  </label>
                  <ProvinceSelectDropdown
                    value={selectedProvinceId}
                    onChange={setSelectedProvinceId}
                    provinces={filteredProvinces}
                    regionFilter={provinceRegionFilter}
                  />
                </div>

                {/* 3. Lọc Loại tổ đội */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Loại tổ đội
                  </label>
                  <SelectDropdown
                    value={teamTypeFilter}
                    onChange={setTeamTypeFilter}
                    options={[
                      { value: 'ALL', label: 'Tất cả loại đội' },
                      { value: 'INSPECTION', label: 'Khảo sát hiện trường' },
                      { value: 'CONSTRUCTION', label: 'Thi công sửa chữa' },
                      { value: 'EMERGENCY', label: 'Cơ động khẩn cấp' },
                    ]}
                  />
                </div>

                {/* 4. Tìm kiếm tổ đội */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tìm kiếm tổ đội
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Tên đội, trụ sở, tổ trưởng..."
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      className="w-full pl-8 pr-7 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium transition-colors"
                    />
                    {teamSearch && (
                      <button
                        type="button"
                        onClick={() => setTeamSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Action bên phải của thanh: Chế độ hiển thị dạng Icon Switcher */}
              <div className="shrink-0 flex flex-col items-start lg:items-end">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Chế độ hiển thị
                </label>
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 gap-1">
                  <button
                    type="button"
                    onClick={() => setTeamsDisplayMode('GROUPED')}
                    title="Gom theo tỉnh / thành phố"
                    className={`p-1.5 rounded-md transition-all flex items-center justify-center cursor-pointer ${
                      teamsDisplayMode === 'GROUPED'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamsDisplayMode('CARDS')}
                    title="Hiển thị dạng thẻ"
                    className={`p-1.5 rounded-md transition-all flex items-center justify-center cursor-pointer ${
                      teamsDisplayMode === 'CARDS'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamsDisplayMode('TABLE')}
                    title="Hiển thị dạng bảng"
                    className={`p-1.5 rounded-md transition-all flex items-center justify-center cursor-pointer ${
                      teamsDisplayMode === 'TABLE'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Dòng tóm tắt gọn gàng bên dưới */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>
                  Hiển thị: <strong className="text-slate-900 font-bold">{filteredTeams.length}</strong> / {teams.length} tổ đội
                </span>
                <span>•</span>
                {(() => {
                  const provincesWithTeams = NATIONAL_34_PROVINCES.filter((p) =>
                    teams.some((t) => checkTeamBelongsToProvince(t, p))
                  ).length;
                  return (
                    <span>
                      Độ phủ: <strong className="text-blue-700 font-bold">{provincesWithTeams}/34</strong> tỉnh thành
                    </span>
                  );
                })()}

                {(selectedProvinceId !== 'ALL' || provinceRegionFilter !== 'ALL' || teamTypeFilter !== 'ALL' || teamSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProvinceId('ALL');
                      setProvinceRegionFilter('ALL');
                      setTeamTypeFilter('ALL');
                      setTeamSearch('');
                    }}
                    className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Xóa lọc</span>
                  </button>
                )}
              </div>

              {selectedProvinceId !== 'ALL' && currentProvince && (
                <div className="text-slate-600 font-medium flex items-center gap-1.5 tabular-nums">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                  <span>{currentProvince.name} • [{currentProvince.center[0]}, {currentProvince.center[1]}]</span>
                </div>
              )}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* NỘI DUNG 1: CHẾ ĐỘ GOM NHÓM THEO TỈNH / THÀNH PHỐ (GROUPED HIERARCHY)     */}
          {/* ========================================================================= */}
          {teamsDisplayMode === 'GROUPED' && (
            <div className="flex flex-col gap-4">
              {(() => {
                // Xác định danh sách tỉnh cần hiển thị
                const targetProvinces = selectedProvinceId === 'ALL'
                  ? filteredProvinces
                  : filteredProvinces.filter((p) => p.id === selectedProvinceId);

                // Tách nhóm: Tỉnh đã có tổ đội & Tỉnh chưa có tổ đội
                const provincesWithTeamsList = targetProvinces.map((prov) => {
                  const provTeams = filteredTeams.filter((t) => checkTeamBelongsToProvince(t, prov));
                  return { prov, teams: provTeams };
                });

                const activeGroup = provincesWithTeamsList.filter((item) => item.teams.length > 0);
                const emptyGroup = provincesWithTeamsList.filter((item) => item.teams.length === 0);

                if (activeGroup.length === 0 && emptyGroup.length === 0) {
                  return (
                    <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-xs text-slate-500">
                      Không tìm thấy tổ đội nào phù hợp với bộ lọc.
                    </div>
                  );
                }

                return (
                  <>
                    {/* Danh sách các Tỉnh / Thành phố đã có tổ đội trực thuộc */}
                    {activeGroup.map(({ prov, teams: provTeams }) => {
                      const isCollapsed = !!collapsedProvinces[prov.id];

                      return (
                        <div
                          key={prov.id}
                          className="bg-white rounded-lg border border-slate-200 overflow-hidden transition-all"
                        >
                          {/* Header của Tỉnh Thành */}
                          <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => toggleProvinceCollapse(prov.id)}
                                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                                title={isCollapsed ? 'Mở rộng tỉnh này' : 'Thu gọn tỉnh này'}
                              >
                                {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                              </button>

                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-sm text-[#0F172A] truncate">
                                    {prov.name}
                                  </span>
                                  {prov.isDirectCity && (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                      TP. trực thuộc TW
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                                    {prov.regionLabel}
                                  </span>
                                </div>
                                {prov.mergedFrom && (
                                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                    Khu vực phụ trách: {prov.mergedFrom}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-emerald-50/80 text-emerald-700 tabular-nums">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                <span>{provTeams.length} tổ đội</span>
                              </span>
                            </div>
                          </div>

                          {/* Danh sách thẻ đội con bên trong tỉnh */}
                          {!isCollapsed && (
                            <div className="p-4 bg-white">
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                {provTeams.map((team) => (
                                  <div
                                    key={team.id}
                                    className="bg-white rounded-lg border border-slate-200 p-4 flex flex-col justify-between gap-3 hover:border-slate-300 hover:shadow-xs transition-all"
                                  >
                                    <div>
                                      <div className="flex items-start justify-between gap-2 mb-2">
                                        <span className="font-semibold text-xs text-[#0F172A] leading-snug line-clamp-1" title={team.name}>
                                          {team.name}
                                        </span>
                                        {renderTeamTypeBadge(team.teamType)}
                                      </div>

                                      {/* Trụ sở & GPS dạng text thuần gọn gàng */}
                                      <div className="text-xs flex items-start gap-1.5">
                                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" strokeWidth={1.5} />
                                        <div className="min-w-0 flex-1">
                                          <span className="text-[#334155] line-clamp-1">
                                            {team.baseAddress || team.zoneName || 'Chưa thiết lập trụ sở'}
                                          </span>
                                          {team.baseLatitude && team.baseLongitude && (
                                            <span className="text-xs text-slate-500 font-mono tabular-nums block mt-0.5">
                                              [{team.baseLatitude.toFixed(4)}, {team.baseLongitude.toFixed(4)}]
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Tổ trưởng + trạng thái + Footer 2 bên */}
                                    <div className="pt-2.5 border-t border-slate-100 flex flex-col gap-2.5 text-xs">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[#334155] font-medium truncate text-xs">
                                          {team.leaderName ? `Tổ trưởng: ${parseStaffName(team.leaderName).name}` : 'Chưa có đội trưởng'}
                                        </span>
                                        {team.activeTaskCount && team.activeTaskCount > 0 ? (
                                          <span className="text-[11px] font-medium text-amber-700 bg-amber-50/80 px-2 py-0.5 rounded whitespace-nowrap tabular-nums">
                                            Đang làm: {team.activeTaskCount} việc
                                          </span>
                                        ) : (
                                          <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded whitespace-nowrap">
                                            ● Sẵn sàng
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                                          <Users className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.5} />
                                          <span>{team.members?.length || 0} thành viên</span>
                                        </span>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => handleOpenEditTeam(team)}
                                            className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-blue-600 hover:border-blue-600 border border-slate-300 rounded-md flex items-center gap-1 cursor-pointer transition-colors"
                                            title="Chỉnh sửa thông tin và thành viên đội"
                                          >
                                            <Edit2 className="w-3 h-3" strokeWidth={1.5} />
                                            <span>Sửa</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteTeam(team)}
                                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                            title="Xóa đội"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Khối các Tỉnh Thành chưa có tổ đội: Gom gọn thành Accordion tinh tế */}
                    {emptyGroup.length > 0 && selectedProvinceId === 'ALL' && (
                      <div className="bg-white rounded-xl border border-dashed border-slate-300 p-4 shadow-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-slate-300" />
                            <h4 className="font-semibold text-xs text-slate-700">
                              Các tỉnh / thành phố chưa có tổ đội ({emptyGroup.length} tỉnh)
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowEmptyProvinces(!showEmptyProvinces)}
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                          >
                            {showEmptyProvinces ? 'Thu gọn' : 'Xem danh sách'}
                          </button>
                        </div>

                        {showEmptyProvinces && (
                          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 pt-3 border-t border-slate-100">
                            {emptyGroup.map(({ prov }) => (
                              <div
                                key={prov.id}
                                className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-800 truncate">{prov.name}</div>
                                  <div className="text-[10px] text-slate-500">{prov.regionLabel}</div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleOpenCreateTeamForProvince(prov)}
                                  className="px-2 py-1 bg-white hover:bg-blue-50 text-blue-600 border border-blue-200 rounded text-[11px] font-semibold cursor-pointer shrink-0 transition-colors"
                                >
                                  + Lập đội
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* ========================================================================= */}
          {/* NỘI DUNG 2: CHẾ ĐỘ THẺ LƯỚI (FLAT CARDS)                                   */}
          {/* ========================================================================= */}
          {teamsDisplayMode === 'CARDS' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {paginatedTeams.map((team) => (
                <div
                  key={team.id}
                  className="bg-white rounded-lg border border-slate-200 p-4 flex flex-col justify-between gap-3 hover:border-slate-300 hover:shadow-xs transition-all"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="font-semibold text-sm text-[#0F172A] leading-snug line-clamp-1" title={team.name}>{team.name}</span>
                      {renderTeamTypeBadge(team.teamType)}
                    </div>

                    <div className="text-xs flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" strokeWidth={1.5} />
                      <div className="min-w-0 flex-1">
                        <span className="text-[#334155] line-clamp-2">
                          {team.baseAddress || team.zoneName || 'Chưa thiết lập trụ sở'}
                        </span>
                        {team.baseLatitude && team.baseLongitude && (
                          <span className="text-xs text-slate-500 font-mono tabular-nums block mt-0.5">
                            [{team.baseLatitude.toFixed(4)}, {team.baseLongitude.toFixed(4)}]
                          </span>
                        )}
                      </div>
                    </div>

                    {team.description && (
                      <p className="text-[11px] text-slate-500 mt-2 line-clamp-2 italic">
                        "{team.description}"
                      </p>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#334155] font-medium truncate">
                        {team.leaderName ? `Tổ trưởng: ${parseStaffName(team.leaderName).name}` : 'Chưa có đội trưởng'}
                      </span>
                      {team.activeTaskCount && team.activeTaskCount > 0 ? (
                        <span className="text-[11px] font-medium text-amber-700 bg-amber-50/80 px-2 py-0.5 rounded whitespace-nowrap tabular-nums">
                          Đang làm: {team.activeTaskCount} việc
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded whitespace-nowrap">
                          ● Sẵn sàng
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                        <Users className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.5} />
                        <span>{team.members?.length || 0} thành viên</span>
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditTeam(team)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-blue-600 hover:border-blue-600 border border-slate-300 rounded-md flex items-center gap-1 cursor-pointer transition-colors"
                          title="Chỉnh sửa thông tin và thành viên đội"
                        >
                          <Edit2 className="w-3 h-3" strokeWidth={1.5} />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTeam(team)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          title="Xóa đội"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                ))}
              </div>
              <Pagination
                currentPage={teamPage}
                totalPages={Math.ceil(filteredTeams.length / teamPageSize) || 1}
                totalElements={filteredTeams.length}
                pageSize={teamPageSize}
                onPageChange={setTeamPage}
                onPageSizeChange={(newSize) => {
                  setTeamPageSize(newSize);
                  setTeamPage(0);
                }}
              />
            </>
          )}

          {/* ========================================================================= */}
          {/* NỘI DUNG 3: CHẾ ĐỘ BẢNG DANH MỤC (HIGH-DENSITY MANAGEMENT TABLE)           */}
          {/* ========================================================================= */}
          {teamsDisplayMode === 'TABLE' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 border-b border-slate-200 tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Tên đội</th>
                      <th className="py-3 px-4">Khu vực phụ trách</th>
                      <th className="py-3 px-4">Loại đội</th>
                      <th className="py-3 px-4">Đội trưởng & thành viên</th>
                      <th className="py-3 px-4">Trụ sở & vị trí</th>
                      <th className="py-3 px-4 text-center">Việc đang làm</th>
                      <th className="py-3 px-4 text-center">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedTeams.map((team) => (
                      <tr key={team.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{team.name}</div>
                          {team.corridor && (
                            <div className="text-[10px] text-slate-400 font-mono">{team.corridor}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-slate-800">
                            {team.zoneName || 'Toàn mạng lưới'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {renderTeamTypeBadge(team.teamType)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">
                            {team.leaderName ? `👑 ${parseStaffName(team.leaderName).name}` : '---'}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Users className="w-3 h-3 text-slate-400" />
                            <span>{team.members?.length || 0} thành viên</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="truncate text-slate-700" title={team.baseAddress}>
                            {team.baseAddress || '---'}
                          </div>
                          {team.baseLatitude && team.baseLongitude && (
                            <div className="text-[10px] text-blue-600 font-mono">
                              [{team.baseLatitude.toFixed(4)}, {team.baseLongitude.toFixed(4)}]
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {team.activeTaskCount && team.activeTaskCount > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              {team.activeTaskCount} việc
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500">
                              0 việc
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {team.isActive ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Sẵn sàng
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Tạm ngưng
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditTeam(team)}
                              className="px-2.5 py-1 text-xs text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded-md flex items-center gap-1 cursor-pointer transition-colors"
                              title="Chỉnh sửa thông tin và thành viên đội"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Sửa ({team.members?.length || 0})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTeam(team)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              title="Xóa đội"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 pb-4 border-t border-slate-100">
                <Pagination
                  currentPage={teamPage}
                  totalPages={Math.ceil(filteredTeams.length / teamPageSize) || 1}
                  totalElements={filteredTeams.length}
                  pageSize={teamPageSize}
                  onPageChange={setTeamPage}
                  onPageSizeChange={(newSize) => {
                    setTeamPageSize(newSize);
                    setTeamPage(0);
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. NỘI DUNG TAB 2: DANH BẠ NHÂN VIÊN */}
      {activeTab === 'STAFF' && (
        <div className="flex flex-col gap-4 -mt-5">
          {/* Thanh Filter dính liền khối Tab ở trên */}
          <div className="bg-white p-4 rounded-b-lg border-x border-b border-slate-200 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end text-xs">
              {/* 1. Chọn Miền / Khu vực (Select Miền) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Khu vực
                </label>
                <SelectDropdown
                  value={staffRegionFilter}
                  onChange={(val) => {
                    setStaffRegionFilter(val as any);
                    setStaffProvinceFilter('ALL');
                  }}
                  options={[
                    { value: 'ALL', label: 'Toàn quốc' },
                    { value: 'NORTH', label: 'Miền Bắc' },
                    { value: 'CENTRAL', label: 'Miền Trung' },
                    { value: 'SOUTH', label: 'Miền Nam' },
                  ]}
                />
              </div>

              {/* 2. Chọn Tỉnh / Thành phố (Custom Dropdown) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Tỉnh / Thành phố
                </label>
                <ProvinceSelectDropdown
                  value={staffProvinceFilter}
                  onChange={setStaffProvinceFilter}
                  provinces={filteredStaffProvinces}
                  regionFilter={staffRegionFilter}
                />
              </div>

              {/* 3. Lọc Tổ đội phụ trách (Dropdown) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Tổ đội phụ trách
                </label>
                <SelectDropdown
                  value={staffTeamFilter}
                  onChange={setStaffTeamFilter}
                  searchable
                  searchPlaceholder="Tìm nhanh tổ đội..."
                  options={[
                    { value: 'ALL', label: 'Tất cả tổ đội' },
                    { value: 'UNASSIGNED', label: 'Chưa vào đội nào' },
                    ...teams.map((t) => ({ value: t.id.toString(), label: t.name })),
                  ]}
                />
              </div>

              {/* 4. Tìm kiếm nhân sự */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Tìm kiếm nhân sự
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Tìm họ tên, email, SĐT, tên đội..."
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    className="w-full pl-8 pr-7 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium transition-colors"
                  />
                  {staffSearch && (
                    <button
                      type="button"
                      onClick={() => setStaffSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Dòng tóm tắt Staff */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>
                  Hiển thị: <strong className="text-slate-900 font-bold">{filteredStaff.length}</strong> / {staffList.length} nhân sự
                </span>
                <span>•</span>
                <span>
                  Chưa vào đội: <strong className="text-amber-700 font-bold">{unassignedStaff.length}</strong> người
                </span>

                {(staffProvinceFilter !== 'ALL' || staffRegionFilter !== 'ALL' || staffTeamFilter !== 'ALL' || staffSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStaffProvinceFilter('ALL');
                      setStaffRegionFilter('ALL');
                      setStaffTeamFilter('ALL');
                      setStaffSearch('');
                    }}
                    className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Xóa lọc</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Bảng danh sách nhân viên */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 border-b border-slate-200 tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Nhân viên</th>
                    <th className="py-3 px-4">Thông tin liên hệ</th>
                    <th className="py-3 px-4">Đội phụ trách</th>
                    <th className="py-3 px-4 text-center">Việc đang làm</th>
                    <th className="py-3 px-4 text-center">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaff.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Không có nhân viên nào phù hợp với bộ lọc bạn chọn.
                      </td>
                    </tr>
                  ) : (
                    paginatedStaff.map((staff) => (
                      <tr key={staff.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Avatar & Tên */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0 border border-blue-200">
                              {staff.fullName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <span>{staff.fullName}</span>
                                {staff.isTeamLeader && (
                                  <span title="Đội trưởng">
                                    <Crown className="w-3.5 h-3.5 text-amber-500" />
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1 max-w-xs">
                                {staff.teamName ? 'Kỹ thuật viên thuộc ' + staff.teamName : 'Chưa vào đội nào'}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Liên hệ */}
                        <td className="py-3 px-4 text-[11px]">
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            <span>{staff.email}</span>
                          </div>
                          {staff.phone && (
                            <div className="flex items-center gap-1.5 text-slate-500 mt-0.5">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              <span>{staff.phone}</span>
                            </div>
                          )}
                        </td>

                        {/* Tổ đội & Địa bàn phụ trách */}
                        <td className="py-3 px-4">
                          <div className="space-y-1">
                            {staff.teamName ? (
                              <div className="font-semibold text-slate-800 line-clamp-1">
                                {staff.teamName}
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                🆓 Chưa vào đội
                              </span>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5">
                              {staff.zoneName && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                  <MapPin className="w-2.5 h-2.5 text-blue-500" />
                                  <span>{staff.zoneName}</span>
                                </span>
                              )}
                              {staff.teamType && renderTeamTypeBadge(staff.teamType)}
                              {staff.isTeamLeader && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  <Crown className="w-3 h-3 text-amber-600" />
                                  Đội trưởng
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Nhiệm vụ đang làm */}
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            {staff.activeTasksCount} nhiệm vụ
                          </span>
                        </td>

                        {/* Trạng thái */}
                        <td className="py-3 px-4 text-center">
                          {staff.isActive ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Hoạt động
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Đã khóa
                            </span>
                          )}
                        </td>

                        {/* Thao tác */}
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenEditStaff(staff)}
                              title="Chỉnh sửa thông tin nhân viên"
                              className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleToggleStaffStatus(staff)}
                              title={staff.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                              className={`p-1 rounded transition-colors ${
                                staff.isActive
                                  ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                  : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                              }`}
                            >
                              {staff.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 pb-4 border-t border-slate-100">
              <Pagination
                currentPage={staffPage}
                totalPages={Math.ceil(filteredStaff.length / staffPageSize) || 1}
                totalElements={filteredStaff.length}
                pageSize={staffPageSize}
                onPageChange={setStaffPage}
                onPageSizeChange={(newSize) => {
                  setStaffPageSize(newSize);
                  setStaffPage(0);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: TẠO / SỬA TỔ ĐỘI (CHÂN NỀN TRẮNG CHUẨN ROADVISION) */}
      {/* ======================================================== */}
      {isTeamModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-2xl max-h-[85vh] rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-in fade-in">
            {/* Header modal cố định */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    {editingTeam ? 'Cập nhật thông tin đội' : 'Thêm tổ đội mới'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {editingTeam ? ('Chỉnh sửa thông tin và thành viên của ' + editingTeam.name) : 'Điền thông tin đội và chọn thành viên phụ trách'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTeamModalOpen(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form nội dung cuộn linh hoạt */}
            <form onSubmit={handleSubmitTeam} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3.5 text-xs">
                                                {/* Chọn Tỉnh / Thành phố phụ trách */}
                <div>
                  <label className="block font-medium text-slate-700 mb-1 text-xs">
                    Tỉnh / Thành phố trực thuộc <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={teamFormData.corridor || (selectedProvinceId !== 'ALL' ? selectedProvinceId : 'HANOI')}
                    onChange={(e) => {
                      const provId = e.target.value;
                      const prov = NATIONAL_34_PROVINCES.find((p) => p.id === provId);
                      if (prov) {
                        const defaultAddr = prov.defaultAddress || `Trụ sở Đội Bảo trì, ${prov.name}`;
                        setTeamFormData((prev) => ({
                          ...prev,
                          corridor: prov.id,
                          zoneName: prov.name,
                          baseAddress: defaultAddr,
                          baseLatitude: prov.center[0],
                          baseLongitude: prov.center[1],
                        }));
                        setAddressSearchQuery(defaultAddr);
                      }
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500 text-xs font-semibold cursor-pointer"
                  >
                    <optgroup label="6 Thành phố Trực thuộc Trung ương">
                      {NATIONAL_34_PROVINCES.filter((p) => p.isDirectCity).map((p) => (
                        <option key={p.id} value={p.id}>
                          ⭐ {p.name} {p.mergedFrom ? `(${p.mergedFrom})` : ''}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="28 Tỉnh (Quy hoạch sáp nhập mới)">
                      {NATIONAL_34_PROVINCES.filter((p) => !p.isDirectCity).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

{/* Tên tổ đội */}
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Tên tổ đội <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Đội khảo sát khu vực Hải Châu"
                    value={teamFormData.name}
                    onChange={(e) => setTeamFormData({ ...teamFormData, name: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Hàng 2: Loại tổ đội & Chỉ định tổ trưởng */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Loại tổ đội
                    </label>
                    <select
                      value={teamFormData.teamType}
                      onChange={(e) => setTeamFormData({ ...teamFormData, teamType: e.target.value as TeamType })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500"
                    >
                      <option value="INSPECTION">Khảo sát & đánh giá hiện trường</option>
                      <option value="CONSTRUCTION">Thi công sửa chữa</option>
                      <option value="EMERGENCY">Cơ động khẩn cấp 24/7</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-medium text-slate-700">
                        Chọn đội trưởng
                      </label>
                      <span className="text-[10px] text-slate-500">
                        {editingTeam ? ('Đội có ' + (editingTeam.members?.length || 0) + ' thành viên') : 'Chưa vào đội'}
                      </span>
                    </div>
                    <select
                      value={teamFormData.leaderId || ''}
                      onChange={(e) =>
                        setTeamFormData({
                          ...teamFormData,
                          leaderId: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500 text-xs font-medium"
                    >
                      <option value="">-- Chưa chọn đội trưởng --</option>
                      {eligibleLeaders.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.email})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Hàng 3: Vị trí Trụ sở / Trạm đóng quân & Bản đồ chọn tọa độ */}
                <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-semibold text-slate-800 text-xs flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-blue-600" />
                      Vị trí trụ sở của đội
                    </label>
                    <span className="text-[10px] text-slate-500">
                      Nhấp vào bản đồ hoặc tìm địa chỉ để chọn vị trí
                    </span>
                  </div>

                  {/* Thanh tìm kiếm địa chỉ trụ sở & Định vị */}
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Nhập địa chỉ hoặc click/kéo ghim trên bản đồ..."
                        value={addressSearchQuery}
                        onChange={(e) => setAddressSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSearchBaseAddress();
                          }
                        }}
                        className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isSearchingAddress || !addressSearchQuery.trim()}
                      onClick={handleSearchBaseAddress}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-md text-xs font-medium transition-colors shrink-0 cursor-pointer flex items-center gap-1"
                      title="Tìm kiếm và định vị theo địa chỉ"
                    >
                      <Search className="w-3 h-3" />
                      <span>{isSearchingAddress ? 'Đang tìm...' : 'Định vị'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGetMyLocation}
                      className="p-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-md text-xs font-medium transition-colors shrink-0 cursor-pointer flex items-center"
                      title="Lấy vị trí GPS hiện tại của tôi"
                    >
                      <Crosshair className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>

                  {/* Bản đồ chọn vị trí trụ sở */}
                  <div className="h-44 w-full rounded-md border border-slate-200 overflow-hidden relative">
                    <MapPicker
                      latitude={teamFormData.baseLatitude || 16.0712}
                      longitude={teamFormData.baseLongitude || 108.2205}
                      onLocationChange={handleTeamBaseLocationChange}
                      className="h-full w-full"
                    />
                  </div>

                  {/* Địa chỉ trụ sở & Tọa độ */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        Địa chỉ trụ sở
                      </label>
                      <input
                        type="text"
                        placeholder="Nhập địa chỉ trụ sở"
                        value={teamFormData.baseAddress || ''}
                        onChange={(e) => setTeamFormData({ ...teamFormData, baseAddress: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        Tọa độ GPS [Lat, Lng]
                      </label>
                      <div className="px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs text-slate-700 font-mono flex items-center justify-between">
                        <span>
                          {teamFormData.baseLatitude?.toFixed(4) || '---'}, {teamFormData.baseLongitude?.toFixed(4) || '---'}
                        </span>
                        <Compass className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hàng 4: Mô tả nhiệm vụ */}
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Mô tả công việc & thiết bị
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Mô tả phạm vi phụ trách, phương tiện hay thiết bị của đội..."
                    value={teamFormData.description}
                    onChange={(e) => setTeamFormData({ ...teamFormData, description: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Hàng 5: Thành viên tổ đội & Chức năng rời đội / Thêm nhân viên */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block font-medium text-slate-700">
                      Thành viên trong đội ({teamFormData.memberIds?.length || 0} người)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {unassignedStaff.length > 0 ? ('Có ' + unassignedStaff.length + ' người chưa vào đội') : 'Chỉ thành viên thuộc đội này'}
                    </span>
                  </div>

                  {/* Danh sách thành viên hiện tại của tổ đội */}
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-40 overflow-y-auto bg-slate-50/50">
                    {(teamFormData.memberIds || []).length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-400 italic">
                        Đội chưa có thành viên nào. Bạn có thể chọn nhân viên bên dưới để thêm vào nhé.
                      </div>
                    ) : (
                      (teamFormData.memberIds || []).map((mId) => {
                        const staff = staffList.find((s) => s.id === mId);
                        if (!staff) return null;
                        const parsed = parseStaffName(staff.fullName);
                        const isLeader = teamFormData.leaderId === staff.id;

                        return (
                          <div
                            key={staff.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 bg-white hover:bg-slate-50 transition-colors text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-[10px] shrink-0">
                                {isLeader ? (
                                  <Crown className="w-3.5 h-3.5 text-amber-600" />
                                ) : (
                                  parsed.name.slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <span className="font-semibold text-slate-900 truncate">{parsed.name}</span>
                              <span className="text-slate-400 text-[11px] truncate hidden sm:inline">({staff.email})</span>
                              {isLeader && (
                                <span className="shrink-0 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                  Đội trưởng
                                </span>
                              )}
                            </div>

                            {/* Nút rời đội trực tiếp */}
                            <button
                              type="button"
                              onClick={() => {
                                const newIds = (teamFormData.memberIds || []).filter((id) => id !== staff.id);
                                const wasLeader = teamFormData.leaderId === staff.id;
                                setTeamFormData({
                                  ...teamFormData,
                                  memberIds: newIds,
                                  leaderId: wasLeader ? undefined : teamFormData.leaderId,
                                });
                                toast.info('Đã gỡ ' + parsed.name + ' khỏi đội (bấm Lưu thay đổi để hoàn tất)');
                              }}
                              className="px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                              title="Chuyển thành viên này ra khỏi đội"
                            >
                              <LogOut className="w-3 h-3" />
                              <span>Rời đội</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Thanh thêm nhanh nhân viên chưa vào đội */}
                  <div className="mt-2 flex items-center gap-2">
                    <select
                      value={staffToAddInTeamForm}
                      onChange={(e) => setStaffToAddInTeamForm(e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">-- Chọn nhân viên chưa vào đội --</option>
                      {unassignedStaff
                        .filter((s) => !(teamFormData.memberIds || []).includes(s.id))
                        .map((s) => {
                          const parsed = parseStaffName(s.fullName);
                          return (
                            <option key={s.id} value={s.id}>
                              {parsed.name + ' (' + s.email + ')' + (s.zoneName ? (' · ' + s.zoneName) : '')}
                            </option>
                          );
                        })}
                    </select>

                    <button
                      type="button"
                      disabled={!staffToAddInTeamForm}
                      onClick={() => {
                        if (!staffToAddInTeamForm) return;
                        const sId = Number(staffToAddInTeamForm);
                        const current = teamFormData.memberIds || [];
                        if (!current.includes(sId)) {
                          setTeamFormData({ ...teamFormData, memberIds: [...current, sId] });
                        }
                        setStaffToAddInTeamForm('');
                      }}
                      className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium rounded-md shadow-2xs transition-colors cursor-pointer shrink-0"
                    >
                      + Thêm vào tổ
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer cố định ở đáy, không bao giờ bị tràn/kịch màn hình */}
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsTeamModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 transition-colors text-xs cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs transition-colors flex items-center gap-1.5 text-xs cursor-pointer disabled:opacity-50"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingTeam ? 'Lưu thay đổi' : 'Tạo tổ đội'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: QUẢN LÝ THÀNH VIÊN TỔ ĐỘI                         */}
      {/* ======================================================== */}
      {managingMembersTeam && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4 animate-in fade-in max-h-[90vh] overflow-y-auto">
            {/* Header modal */}
            <div className="flex items-start justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 text-base">
                      Quản lý Thành viên: {managingMembersTeam.name}
                    </h3>
                    {renderTeamTypeBadge(managingMembersTeam.teamType)}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {managingMembersTeam.zoneName || 'Đơn vị phụ trách'} • {managingMembersTeam.corridor || 'Tuyến hành lang'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManagingMembersTeam(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Khối 1: Bổ sung nhân sự vào tổ - Tinh gọn, thanh thoát */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                  Thêm nhân viên vào đội
                </span>
                <span className="text-[11px] text-slate-500">
                  {unassignedStaffInManagingTeamProvince.length} người chưa vào đội tại khu vực
                </span>
              </div>

              {/* Dòng chọn nhân viên & nút thêm */}
              <div className="flex items-center gap-2">
                <select
                  value={selectedStaffToAdd}
                  onChange={(e) => setSelectedStaffToAdd(e.target.value)}
                  className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                >
                  <option value="">-- Chọn nhân viên chưa vào đội --</option>
                  {unassignedStaffInManagingTeamProvince.length > 0 && (
                    <optgroup label={`Nhân viên chưa vào đội tại ${managingMembersTeam.zoneName || 'khu vực'} (${unassignedStaffInManagingTeamProvince.length})`}>
                      {unassignedStaffInManagingTeamProvince.map((s) => {
                        const parsed = parseStaffName(s.fullName);
                        return (
                          <option key={s.id} value={s.id}>
                            ⭐ {parsed.name} ({s.email}) {s.phone ? `· ${s.phone}` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  {otherUnassignedStaff.length > 0 && (
                    <optgroup label={`Nhân viên chưa vào đội ở khu vực khác (${otherUnassignedStaff.length})`}>
                      {otherUnassignedStaff.map((s) => {
                        const parsed = parseStaffName(s.fullName);
                        return (
                          <option key={s.id} value={s.id}>
                            {parsed.name} ({s.email}) {s.zoneName ? `· ${s.zoneName}` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                </select>

                <button
                  type="button"
                  disabled={submitting || !selectedStaffToAdd}
                  onClick={() => handleAddMemberToTeam()}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Đang thêm...' : 'Thêm vào đội'}</span>
                </button>
              </div>

              {/* Quick-add chips: Ưu tiên nhân sự chưa vào đội cùng địa bàn */}
              {unassignedStaff.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 pt-0.5">
                  <span className="text-slate-400 font-medium">Thêm nhanh:</span>
                  {(unassignedStaffInManagingTeamProvince.length > 0
                    ? unassignedStaffInManagingTeamProvince
                    : unassignedStaff.slice(0, 6)
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleAddMemberToTeam(s.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 transition-all cursor-pointer font-medium shadow-2xs"
                      title={`Thêm ngay ${s.fullName} vào đội`}
                    >
                      <Plus className="w-3 h-3 text-blue-600" />
                      <span>{parseStaffName(s.fullName).name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Khối 2: Danh sách thành viên hiện tại */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-slate-600" />
                  <span>
                    Danh sách thành viên hiện tại ({managingMembersTeam.members?.length || 0} người)
                  </span>
                </h4>
                <span className="text-[11px] text-slate-500">
                  Đội trưởng: <strong className="text-slate-800">{managingMembersTeam.leaderName || 'Chưa có'}</strong>
                </span>
              </div>

              {(!managingMembersTeam.members || managingMembersTeam.members.length === 0) ? (
                <div className="p-8 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                  Đội này hiện chưa có thành viên nào. Bạn hãy chọn nhân viên ở trên để thêm vào đội nhé.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                  {managingMembersTeam.members.map((member) => {
                    const isLeader = member.id === managingMembersTeam.leaderId || member.isTeamLeader;
                    const { name: cleanName, affiliation } = parseStaffName(member.fullName);

                    return (
                      <div
                        key={member.id}
                        className={`min-h-[56px] py-2.5 px-4 flex items-center justify-between gap-3 transition-colors ${
                          isLeader ? 'bg-amber-50/20' : 'hover:bg-slate-50'
                        }`}
                      >
                        {/* Cột trái: Avatar + 2 dòng thông tin gọn gàng */}
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                              isLeader
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isLeader ? (
                              <Crown className="w-4 h-4 text-amber-600" />
                            ) : (
                              cleanName
                                .split(' ')
                                .map((n) => n[0])
                                .slice(-2)
                                .join('')
                                .toUpperCase()
                            )}
                          </div>

                          <div className="min-w-0">
                            {/* Dòng 1: Tên đậm + badge vai trò + tag phụ thuộc nếu có */}
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="font-semibold text-xs text-slate-900 truncate max-w-[180px] sm:max-w-[240px]"
                                title={member.fullName}
                              >
                                {cleanName}
                              </span>

                              {isLeader && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                                  <Crown className="w-2.5 h-2.5 text-amber-600" /> Đội trưởng
                                </span>
                              )}

                              {affiliation && (
                                <span
                                  className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded truncate max-w-[160px]"
                                  title={affiliation}
                                >
                                  {affiliation}
                                </span>
                              )}
                            </div>

                            {/* Dòng 2 (phụ, xám nhỏ, không bullet thừa): SĐT · email · chuyên môn */}
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {[member.phone, member.email]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                        </div>

                        {/* Cột phải: Thao tác (nhẹ nhàng, không nút khối dày đặc) */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isLeader && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleSetTeamLeader(member.id, cleanName)}
                              className="text-[11px] font-medium text-slate-600 hover:text-amber-800 hover:bg-amber-50 px-2 py-1 rounded transition-colors cursor-pointer"
                              title="Chọn người này làm đội trưởng"
                            >
                              Chọn làm đội trưởng
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleRemoveMemberFromTeam(member.id, cleanName)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="Chuyển nhân viên này ra khỏi đội"
                          >
                            <span>Rời đội</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                💡 Khi rời đội, nhân viên sẽ chuyển về trạng thái <strong>Chưa vào đội</strong> và có thể thêm vào đội khác bất cứ lúc nào.
              </span>
              <button
                type="button"
                onClick={() => setManagingMembersTeam(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: TẠO / SỬA NHÂN VIÊN                               */}
      {/* ======================================================== */}
      {isStaffModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-lg border border-slate-200 shadow-xl p-6 flex flex-col gap-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-md bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </div>
                <h3 className="font-semibold text-slate-900 text-sm">
                  {editingStaff ? 'Cập nhật thông tin nhân viên' : 'Thêm nhân viên mới'}
                </h3>
              </div>
              <button
                onClick={() => setIsStaffModalOpen(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitStaff} className="flex flex-col gap-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Họ và tên <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: KS. Nguyễn Văn An"
                  value={staffFormData.fullName}
                  onChange={(e) => setStaffFormData({ ...staffFormData, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Email đăng nhập {!editingStaff && <span className="text-rose-600">*</span>}
                  </label>
                  <input
                    type="email"
                    required={!editingStaff}
                    disabled={!!editingStaff}
                    placeholder="staff.name@roadcare.gov.vn"
                    value={staffFormData.email}
                    onChange={(e) => setStaffFormData({ ...staffFormData, email: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    placeholder="0909xxxxxx"
                    value={staffFormData.phone}
                    onChange={(e) => setStaffFormData({ ...staffFormData, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {editingStaff ? 'Đổi mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo'}
                </label>
                <input
                  type="password"
                  placeholder={editingStaff ? 'Để trống nếu không đổi mật khẩu' : 'Mặc định: 12345678'}
                  value={staffFormData.password}
                  onChange={(e) => setStaffFormData({ ...staffFormData, password: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Địa bàn phụ trách & Tổ đội */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Tỉnh / Thành phố phụ trách <span className="text-rose-600">*</span>
                  </label>
                  <ProvinceSelectDropdown
                    value={staffFormData.corridor || 'HANOI'}
                    onChange={(provId) => {
                      const prov = NATIONAL_34_PROVINCES.find((p) => p.id === provId);
                      setStaffFormData({
                        ...staffFormData,
                        corridor: provId,
                        zoneName: prov ? prov.name : 'TP. Hà Nội',
                        teamId: undefined, // Reset tổ đội khi đổi tỉnh để tránh gán sai địa bàn
                        isTeamLeader: false,
                      });
                    }}
                    showAllOption={false}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-slate-700">
                      Thuộc tổ đội
                    </label>
                    <span className="text-[10px] text-slate-500">
                      {teamsInSelectedProvince.length} đội tại địa bàn
                    </span>
                  </div>
                  <select
                    value={staffFormData.teamId || ''}
                    onChange={(e) => {
                      const tId = e.target.value ? Number(e.target.value) : undefined;
                      const selectedTeam = tId ? teams.find((t) => t.id === tId) : null;
                      setStaffFormData({
                        ...staffFormData,
                        teamId: tId,
                        isTeamLeader: tId ? staffFormData.isTeamLeader : false,
                        zoneName: selectedTeam?.zoneName || staffFormData.zoneName,
                      });
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                  >
                    <option value="">-- Chưa vào đội nào --</option>
                    {teamsInSelectedProvince.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Chỉ định làm Đội trưởng (Chỉ khả dụng khi đã chọn Tổ Đội) */}
              {staffFormData.teamId && (
                <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 flex items-center">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={staffFormData.isTeamLeader}
                      onChange={(e) => setStaffFormData({ ...staffFormData, isTeamLeader: e.target.checked })}
                      className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500"
                    />
                    <span className="flex items-center gap-1 font-semibold text-slate-900">
                      <Crown className="w-3.5 h-3.5 text-amber-500" />
                      Chọn làm đội trưởng của đội này
                    </span>
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsStaffModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs transition-colors flex items-center gap-1.5"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingStaff ? 'Lưu hồ sơ' : 'Tạo nhân viên'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. MODAL XEM CHI TIẾT CÁC NHIỆM VỤ ĐANG THỰC HIỆN CỦA TỔ ĐỘI */}
      {viewingTasksTeam && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4 animate-in fade-in max-h-[90vh]">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    Hàng đợi nhiệm vụ: {viewingTasksTeam.name}
                  </h3>
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                    <span>📍 {viewingTasksTeam.zoneName || viewingTasksTeam.corridor || 'Toàn mạng lưới'}</span>
                    <span>•</span>
                    <span>👤 {viewingTasksTeam.leaderName || 'Chưa có đội trưởng'}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingTasksTeam(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sub-header status badge */}
            <div className="flex items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700">Trạng thái hiện tại:</span>
                {viewingTasksTeam.availabilityStatus === 'OVERLOADED' ? (
                  <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                    🔴 Quá tải ({viewingTasksTeam.activeTaskCount} việc)
                  </span>
                ) : viewingTasksTeam.availabilityStatus === 'BUSY' ? (
                  <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    🟡 Đang thi công / khảo sát ({viewingTasksTeam.activeTaskCount} việc)
                  </span>
                ) : (
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    🟢 Sẵn sàng nhận việc
                  </span>
                )}
              </div>
              <span className="text-slate-500 font-medium">
                Tổng cộng {viewingTasksTeam.activeTasks?.length || viewingTasksTeam.activeTaskCount || 0} công việc
              </span>
            </div>

            {/* Task list container */}
            <div className="overflow-y-auto space-y-2.5 max-h-96 pr-1">
              {viewingTasksTeam.activeTasks && viewingTasksTeam.activeTasks.length > 0 ? (
                viewingTasksTeam.activeTasks.map((task, idx) => (
                  <div
                    key={task.id}
                    className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-blue-300 hover:shadow-xs transition-all flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          #{idx + 1}
                        </span>
                        <Link
                          to={`/incidents/${task.id}`}
                          target="_blank"
                          className="font-mono text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1"
                        >
                          <span>{task.ticketCode}</span>
                          <Eye className="w-3.5 h-3.5" />
                        </Link>
                        <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                          {task.category === 'POTHOLE' ? 'Ổ gà / Hố sụt' : task.category === 'ROAD_CRACK' ? 'Nứt mặt đường' : task.category === 'ROAD_FLOODING' ? 'Ngập úng' : 'Chướng ngại vật'}
                        </span>
                        {task.severity && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                            task.severity === 'CRITICAL' ? 'bg-rose-100 text-rose-800' : task.severity === 'HIGH' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {task.severity}
                          </span>
                        )}
                      </div>

                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                        {task.status}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-slate-900">
                      {task.title}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{task.address || 'Không rõ địa chỉ'}</span>
                      </span>
                      {task.plannedDeadline && (
                        <span className="flex items-center gap-1 text-amber-700 font-medium shrink-0 ml-2">
                          <Clock className="w-3 h-3 text-amber-600" />
                          <span>Hạn: {new Date(task.plannedDeadline).toLocaleString('vi-VN')}</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))
              ) : viewingTasksTeam.currentActiveIncidentTicket ? (
                <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/70 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-amber-950">
                      {viewingTasksTeam.currentActiveIncidentTicket}
                    </span>
                    <span className="text-[11px] font-medium bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                      Đang xử lý tại hiện trường
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-900">
                    {viewingTasksTeam.currentActiveIncidentTitle || 'Nhiệm vụ sửa chữa mặt đường'}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-xs text-slate-500">
                  Tổ đội hiện tại chưa có nhiệm vụ nào đang xử lý.
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex justify-between items-center pt-3 border-t border-slate-200">
              <span className="text-[11px] text-slate-500">
                Nhấp vào mã sự cố để xem chi tiết thông tin và ảnh hiện trường.
              </span>
              <button
                type="button"
                onClick={() => setViewingTasksTeam(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
