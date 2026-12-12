import { Incident } from '../../types';

export type DateRangeFilter = 'TODAY' | '7D' | '30D' | 'ALL';

export const DATE_RANGE_OPTIONS: Array<{ id: DateRangeFilter; label: string }> = [
  { id: 'TODAY', label: 'Hôm nay' },
  { id: '7D', label: '7 ngày qua' },
  { id: '30D', label: '30 ngày qua' },
  { id: 'ALL', label: 'Tất cả' },
];

export const SEVERITY_META: Record<
  string,
  { label: string; color: string; dotClass: string; badgeClass: string }
> = {
  CRITICAL: {
    label: 'Khẩn cấp',
    color: '#e11d48',
    dotClass: 'bg-rose-600',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  HIGH: {
    label: 'Nghiêm trọng',
    color: '#f97316',
    dotClass: 'bg-orange-500',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  MEDIUM: {
    label: 'Trung bình',
    color: '#f59e0b',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  LOW: {
    label: 'Nhẹ',
    color: '#10b981',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export function filterIncidentsByDate(items: Incident[], range: DateRangeFilter): Incident[] {
  if (range === 'ALL') return items;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  return items.filter((item) => {
    if (!item.createdAt) return false;
    const createdMs = new Date(item.createdAt).getTime();
    if (Number.isNaN(createdMs)) return false;

    if (range === 'TODAY') return createdMs >= startOfToday;
    if (range === '7D') return createdMs >= now.getTime() - 7 * dayMs;
    if (range === '30D') return createdMs >= now.getTime() - 30 * dayMs;
    return true;
  });
}

export function isTodayIso(dateStr?: string): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function isOverdueIncident(item: Incident): boolean {
  if (!item.plannedDeadline) return false;
  if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(item.status)) return false;
  return Date.now() > new Date(item.plannedDeadline).getTime();
}

export function extractAreaLabel(item: Incident): string {
  if (item.zoneName && item.zoneName.trim()) return item.zoneName.trim();
  if (item.address && item.address.trim()) {
    const parts = item.address
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p && !/việt nam|vietnam|\d{5,}/i.test(p));
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }
  return 'Khu vực khác';
}
