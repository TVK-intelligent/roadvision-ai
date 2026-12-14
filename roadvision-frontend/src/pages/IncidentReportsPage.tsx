import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { incidentApi } from '../services/incidentApi';
import { Incident, Category, Severity } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Pagination } from '../components/Pagination';
import { SelectDropdown } from '../components/SelectDropdown';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/ui/PageHeader';
import {
  FileText,
  Search,
  Filter,
  Eye,
  Video,
  User,
  MapPin,
  CheckCircle2,
  RotateCcw,
  Copy,
  Layers,
  Clock,
} from 'lucide-react';

const CATEGORY_NAMES: Record<Category, string> = {
  POTHOLE: 'Ổ gà mặt đường',
  ROAD_CRACK: 'Nứt mặt đường',
  ROAD_OBSTACLE: 'Vật cản giao thông',
  ROAD_FLOODING: 'Điểm ngập úng',
  COMPLEX_DAMAGE: 'Hư hỏng phức tạp',
  OTHER: 'Khác',
};

const SEVERITY_BADGES: Record<Severity, { bg: string; text: string; label: string }> = {
  CRITICAL: { bg: 'bg-rose-50 text-rose-700 border-rose-200', text: 'text-rose-700', label: 'Cực kỳ nghiêm trọng' },
  HIGH: { bg: 'bg-amber-50 text-amber-700 border-amber-200', text: 'text-amber-700', label: 'Nghiêm trọng' },
  MEDIUM: { bg: 'bg-yellow-50 text-yellow-800 border-yellow-200', text: 'text-yellow-800', label: 'Trung bình' },
  LOW: { bg: 'bg-blue-50 text-blue-700 border-blue-200', text: 'text-blue-700', label: 'Nhẹ' },
};

export const IncidentReportsPage: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Bộ lọc
  const [searchTerm, setSearchTerm] = useState<string>(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Phân trang
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(8);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);

  const getStatusesParam = (filter: string): string | undefined => {
    switch (filter) {
      case 'NEW':
        return 'SUBMITTED,AI_ANALYZED';
      case 'VERIFIED':
        return 'VERIFIED';
      case 'IN_ACTION':
        return 'INSPECTION_ASSIGNED,INSPECTING,INSPECTED,ASSIGNED,IN_PROGRESS';
      case 'RESOLVED':
        return 'PENDING_ACCEPTANCE,RESOLVED,CLOSED';
      default:
        return undefined;
    }
  };

  const fetchIncidents = useCallback(async (targetPage = page, targetSize = pageSize) => {
    try {
      setLoading(true);
      const res = await incidentApi.getIncidents({
        page: targetPage,
        size: targetSize,
        search: searchTerm.trim() || undefined,
        statuses: getStatusesParam(statusFilter),
        category: categoryFilter !== 'ALL' ? (categoryFilter as Category) : undefined,
      });

      if (res.data) {
        const rawContent = res.data.content || [];
        const sortedContent = [...rawContent].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setIncidents(sortedContent);
        setTotalPages(res.data.totalPages || 0);
        setTotalElements(res.data.totalElements || 0);
      }
    } catch (err: any) {
      toast.error('Không thể tải danh sách báo cáo sự cố. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchTerm, statusFilter, categoryFilter, toast]);

  useEffect(() => {
    const q = searchParams.get('search') || '';
    if (q !== searchTerm) {
      setSearchTerm(q);
      setPage(0);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchIncidents(page, pageSize);
  }, [page, pageSize, categoryFilter, statusFilter]);

  // Handle Search submit
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    fetchIncidents(0, pageSize);
  };

  const filteredIncidents = incidents;

  // Thống kê nhanh
  const stats = useMemo(() => {
    const total = totalElements || incidents.length;
    const citizenCount = incidents.length;
    const inActionCount = incidents.filter((i) => ['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED', 'ASSIGNED', 'IN_PROGRESS'].includes(i.status)).length;
    const resolvedCount = incidents.filter((i) => ['RESOLVED', 'CLOSED'].includes(i.status)).length;

    return { total, citizenCount, inActionCount, resolvedCount };
  }, [totalElements, incidents]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`Đã sao chép: ${text}`);
  };

  return (
    <div className="flex flex-col gap-5 pb-24">
      {/* 1. Header Banner đồng bộ */}
      <PageHeader
        eyebrow="Thông tin cộng đồng • RoadVision"
        eyebrowIcon={<FileText className="w-4 h-4 text-blue-600" />}
        eyebrowClassName="text-blue-700"
        title="Danh sách & Tra cứu sự cố đường bộ"
        description="Theo dõi các phản ánh hư hỏng mặt đường từ người dân và tiến độ sửa chữa trên toàn tuyến."
        rightContent={
          <>
            <button
              type="button"
              onClick={() => fetchIncidents(page)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-200 transition-colors cursor-pointer"
              title="Làm mới dữ liệu"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              <span>Làm mới</span>
            </button>
            <Link
              to="/map"
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Xem bản đồ</span>
            </Link>
          </>
        }
      />

      {/* 2. Thẻ KPI Thống Kê Tổng Quan (Enterprise SaaS: border-t-2, tabular-nums) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="h-full bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-slate-400 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Tổng số phản ánh</span>
            <FileText className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">{stats.total}</div>
          <div className="text-xs text-slate-500 mt-1 truncate">Phản ánh toàn hệ thống</div>
        </div>

        <div className="h-full bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-blue-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Người dân phản ánh</span>
            <User className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">{stats.citizenCount}</div>
          <div className="text-xs text-slate-500 mt-1 truncate">Hồ sơ đã tiếp nhận</div>
        </div>

        <div className="h-full bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-amber-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Đang xử lý</span>
            <Clock className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">{stats.inActionCount}</div>
          <div className="text-xs text-slate-500 mt-1 truncate">Đang khảo sát &amp; thi công</div>
        </div>

        <div className="h-full bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-emerald-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Đã hoàn thành</span>
            <CheckCircle2 className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">{stats.resolvedCount}</div>
          <div className="text-xs text-slate-500 mt-1 truncate">Đã nghiệm thu sửa xong</div>
        </div>
      </div>

      {/* 3. Khối Thống Nhất: Bộ Lọc & Bảng Dữ Liệu Báo Cáo Sự Cố */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-col md:flex-row items-center gap-3">
            {/* Ô Tìm Kiếm */}
            <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
              <input
                type="text"
                placeholder="Tìm theo mã phản ánh (#RC-...), tên đường, địa chỉ hoặc người gửi..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-9 bg-slate-50 border border-slate-200 text-xs rounded-md pl-9 pr-24 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
              />
              <button
                type="submit"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 px-3 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Tìm kiếm
              </button>
            </form>
          </div>

          {/* Hàng lọc Phụ: Loại hư hại & Trạng thái */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-medium mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} /> Trạng thái:
            </span>
            {[
              { id: 'ALL', label: 'Tất cả trạng thái' },
              { id: 'NEW', label: 'Mới gửi / Đang kiểm tra' },
              { id: 'VERIFIED', label: 'Đã xác minh' },
              { id: 'IN_ACTION', label: 'Đang khảo sát & sửa chữa' },
              { id: 'RESOLVED', label: 'Đã sửa xong' },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => {
                  setStatusFilter(st.id);
                  setPage(0);
                }}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === st.id
                    ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-200'
                    : 'text-slate-600 hover:text-slate-900 bg-slate-50 border border-slate-200/80'
                }`}
              >
                {st.label}
              </button>
            ))}

            <div className="ml-auto flex items-center gap-2">
              <span className="text-slate-500 font-medium whitespace-nowrap">Loại sự cố:</span>
              <div className="w-48">
                <SelectDropdown
                  value={categoryFilter}
                  onChange={(val) => {
                    setCategoryFilter(val);
                    setPage(0);
                  }}
                  options={[
                    { value: 'ALL', label: 'Tất cả loại' },
                    { value: 'POTHOLE', label: 'Ổ gà mặt đường' },
                    { value: 'ROAD_CRACK', label: 'Nứt mặt đường' },
                    { value: 'ROAD_OBSTACLE', label: 'Vật cản giao thông' },
                    { value: 'ROAD_FLOODING', label: 'Điểm ngập úng' },
                  ]}
                  buttonClassName="h-9 py-1"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                <th className="py-2.5 px-2.5">Mã phản ánh</th>
                <th className="py-2.5 px-2.5">Ảnh</th>
                <th className="py-2.5 px-2.5">Vị trí & tuyến đường</th>
                <th className="py-2.5 px-2.5">Người gửi</th>
                <th className="py-2.5 px-2.5">Loại & mức độ</th>
                <th className="py-2.5 px-2.5">AI</th>
                <th className="py-2.5 px-2.5">Trạng thái</th>
                <th className="py-2.5 px-2.5 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RotateCcw className="w-6 h-6 animate-spin text-blue-600" />
                      <span>Đang tải danh sách sự cố...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredIncidents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileText className="w-8 h-8 text-slate-400" />
                      <span>Chưa có phản ánh nào phù hợp với tìm kiếm của bạn.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredIncidents.map((inc) => {
                  const sevInfo = SEVERITY_BADGES[inc.severity] || SEVERITY_BADGES.MEDIUM;
                  const confidence = inc.aiDetection?.confidence
                    ? Math.round(inc.aiDetection.confidence * 100)
                    : 85;

                  return (
                    <tr
                      key={inc.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Cột 1: Mã phiếu & ID */}
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-bold text-blue-700 group-hover:text-blue-900">
                              {inc.ticketCode || `#RC-${inc.id}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(inc.ticketCode || `#RC-${inc.id}`)}
                              className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                              title="Sao chép mã phản ánh"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">
                            ID #{inc.id}
                          </span>
                        </div>
                      </td>

                      {/* Cột 2: Ảnh thumbnail hiện trường */}
                      <td className="py-2.5 px-2.5">
                        <div className="relative w-14 h-10 rounded-lg bg-slate-100 overflow-hidden border border-slate-200 shrink-0">
                          {inc.imageUrl ? (
                            <img
                              src={inc.imageUrl}
                              alt={inc.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400 text-[10px]">
                              Không ảnh
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Cột 3: Vị trí & Tuyến đường */}
                      <td className="py-2.5 px-2.5 max-w-[185px]">
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="font-medium text-slate-900 truncate" title={inc.address}>
                            {inc.address || 'Chưa xác định địa chỉ chi tiết'}
                          </span>
                          {inc.routeCorridor && (
                            <span className="text-[11px] text-blue-600 font-mono flex items-center gap-1 truncate">
                              <MapPin className="w-3 h-3 shrink-0 text-blue-500" />
                              <span className="truncate">{inc.routeCorridor}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Cột 4: Người phản ánh */}
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-semibold max-w-[145px]">
                          <User className="w-3 h-3 text-blue-600 shrink-0" />
                          <span className="truncate">{inc.reporterName || 'Người dân'}</span>
                          {inc.reporterReputationScore !== undefined && (
                            <span className="text-[9px] px-1 rounded bg-blue-200 text-blue-900 font-mono shrink-0">
                              {inc.reporterReputationScore}đ
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Cột 5: Loại hư hại & Mức độ */}
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="font-semibold text-slate-800">
                            {CATEGORY_NAMES[inc.category] || inc.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${sevInfo.bg}`}
                          >
                            {sevInfo.label}
                          </span>
                        </div>
                      </td>

                      {/* Cột 6: Độ tin cậy AI */}
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <div className="w-9 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-blue-600 h-full rounded-full"
                              style={{ width: `${confidence}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-bold text-blue-700">
                            {confidence}%
                          </span>
                        </div>
                      </td>

                      {/* Cột 7: Trạng thái hiện tại */}
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <StatusBadge status={inc.status} />
                      </td>

                      {/* Cột 8: Hành động */}
                      <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        <Link
                          to={`/incidents/${inc.id}`}
                          className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-blue-600 transition-colors shrink-0 shadow-2xs"
                          title="Xem chi tiết phản ánh"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        {totalElements > 0 && (
          <div className="px-4 pb-4 border-t border-slate-100">
            <Pagination
              currentPage={page}
              totalPages={totalPages || 1}
              totalElements={totalElements}
              pageSize={pageSize}
              onPageChange={(p) => setPage(p)}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setPage(0);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
