import { User } from '../types';

export const TASKS_UPDATED_EVENT = 'roadvision:tasks-updated';
export const AUTH_EXPIRED_EVENT = 'roadvision:auth-expired';

/**
 * Thông báo cho Sidebar và các thành phần liên quan làm mới bộ đếm nhiệm vụ thực địa.
 */
export function notifyTasksUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TASKS_UPDATED_EVENT));
  }
}

/**
 * Thông báo đồng bộ xóa state AuthContext khi token hết hạn hoặc không hợp lệ.
 */
export function notifyAuthExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
  }
}

/**
 * Kiểm tra xem có cần chuyển hướng về không gian làm việc mặc định sau khi đổi vai trò/tài khoản không.
 */
export function shouldRedirectAfterRoleSwitch(pathname: string): boolean {
  if (pathname === '/') return false;
  if (
    pathname.startsWith('/map') ||
    pathname.startsWith('/incidents/') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/photo-guide') ||
    pathname.startsWith('/leaderboard')
  ) {
    return false;
  }
  return true;
}

/**
 * Tạo liên kết mở chỉ đường Google Maps từ tọa độ GPS hiện trường.
 */
export function buildGoogleMapsDirectionsUrl(lat?: number, lng?: number): string | null {
  if (lat === undefined || lng === undefined || isNaN(Number(lat)) || isNaN(Number(lng))) {
    return null;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export type StaffTeamScope = 'INSPECTION' | 'CONSTRUCTION' | 'EMERGENCY' | 'PATROL';

/**
 * Chuẩn hóa phạm vi đội tác nghiệp cho ROLE_STAFF dựa vào teamType (có fallback an toàn).
 */
export function getStaffTeamScope(user: User | null | undefined): StaffTeamScope | null {
  if (!user || user.role !== 'ROLE_STAFF') return null;
  if (user.teamType) return user.teamType;
  const email = user.email?.toLowerCase() || '';
  if (email.includes('tc.') || email.includes('construct')) return 'CONSTRUCTION';
  if (email.includes('emergency') || email.includes('khancap')) return 'EMERGENCY';
  return 'INSPECTION';
}

export function canAccessInspection(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'ROLE_ADMIN') return true;
  if (user.role !== 'ROLE_STAFF') return false;
  const scope = getStaffTeamScope(user);
  return scope === 'INSPECTION' || scope === 'EMERGENCY';
}

export function canAccessConstruction(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'ROLE_ADMIN') return true;
  if (user.role !== 'ROLE_STAFF') return false;
  const scope = getStaffTeamScope(user);
  return scope === 'CONSTRUCTION' || scope === 'EMERGENCY';
}

/**
 * Trả về route làm việc chính mặc định của từng vai trò / tổ đội.
 */
export function getDefaultWorkspaceRoute(user: User | null | undefined): string {
  if (!user) return '/';
  if (user.role === 'ROLE_ADMIN') return '/dispatch';
  if (user.role === 'ROLE_CITIZEN') return '/my-reports';
  if (user.role === 'ROLE_STAFF') {
    const scope = getStaffTeamScope(user);
    if (scope === 'CONSTRUCTION') return '/construction-tasks';
    return '/inspection-tasks';
  }
  return '/';
}

/**
 * Route dự phòng khi tìm kiếm toàn cục trên Topbar không có kết quả khớp tức thì.
 */
export function getSearchFallbackRoute(user: User | null | undefined, query: string): string {
  const encoded = encodeURIComponent(query.trim());
  if (!user) return `/map`;
  if (user.role === 'ROLE_ADMIN' || user.role === 'ROLE_STAFF') {
    return `/reports?search=${encoded}`;
  }
  return `/my-reports?search=${encoded}`;
}

export interface RoleVisualMeta {
  roleLabel: string;
  shortLabel: string;
  badgeClass: string;
  darkBadgeClass: string;
  dotClass: string;
  accentTextClass: string;
  teamScopeLabel?: string;
}

/**
 * Hệ thống nhãn và màu sắc nhất quán giữa Sidebar, Topbar, HomePage và AccessDenied.
 */
export function getRoleVisualMeta(user: User | null | undefined): RoleVisualMeta {
  if (!user) {
    return {
      roleLabel: 'Khách',
      shortLabel: 'Khách',
      badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200',
      darkBadgeClass: 'bg-slate-800 text-slate-300 border border-slate-700',
      dotClass: 'bg-slate-400',
      accentTextClass: 'text-slate-600',
    };
  }

  if (user.role === 'ROLE_ADMIN') {
    return {
      roleLabel: 'Quản trị viên',
      shortLabel: 'Quản trị viên',
      badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
      darkBadgeClass: 'bg-rose-500/15 text-rose-300 border border-rose-400/30',
      dotClass: 'bg-rose-500',
      accentTextClass: 'text-rose-600',
      teamScopeLabel: 'Quản lý toàn hệ thống',
    };
  }

  if (user.role === 'ROLE_STAFF') {
    const scope = getStaffTeamScope(user);
    if (scope === 'CONSTRUCTION') {
      return {
        roleLabel: user.isTeamLeader ? 'Tổ trưởng thi công' : 'Kỹ thuật viên thi công',
        shortLabel: 'Đội thi công',
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
        darkBadgeClass: 'bg-amber-500/15 text-amber-300 border border-amber-400/30',
        dotClass: 'bg-amber-500',
        accentTextClass: 'text-amber-600',
        teamScopeLabel: user.teamName || 'Đội thi công sửa chữa',
      };
    }
    if (scope === 'EMERGENCY') {
      return {
        roleLabel: user.isTeamLeader ? 'Tổ trưởng phản ứng nhanh' : 'Kỹ thuật viên phản ứng nhanh',
        shortLabel: 'Phản ứng nhanh',
        badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
        darkBadgeClass: 'bg-rose-500/15 text-rose-300 border border-rose-400/30',
        dotClass: 'bg-rose-500',
        accentTextClass: 'text-rose-600',
        teamScopeLabel: user.teamName || 'Đội phản ứng nhanh',
      };
    }
    return {
      roleLabel: user.isTeamLeader ? 'Tổ trưởng khảo sát' : 'Kỹ thuật viên khảo sát',
      shortLabel: 'Đội khảo sát',
      badgeClass: 'bg-teal-50 text-teal-800 border border-teal-200',
      darkBadgeClass: 'bg-teal-500/15 text-teal-300 border border-teal-400/30',
      dotClass: 'bg-teal-500',
      accentTextClass: 'text-teal-600',
      teamScopeLabel: user.teamName || 'Đội khảo sát hiện trường',
    };
  }

  return {
    roleLabel: 'Người dân',
    shortLabel: 'Người dân',
    badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
    darkBadgeClass: 'bg-blue-500/15 text-blue-300 border border-blue-400/30',
    dotClass: 'bg-blue-500',
    accentTextClass: 'text-blue-600',
    teamScopeLabel: `Điểm uy tín: ${user.reputationScore ?? 50}`,
  };
}
