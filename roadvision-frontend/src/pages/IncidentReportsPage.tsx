import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { incidentApi } from '../services/incidentApi';
import { Incident, Category, Severity } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Pagination } from '../components/Pagination';
import { SelectDropdown } from '../components/SelectDropdown';
import { useToast } from '../components/Toast';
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

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Bộ lọc
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Phân trang
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(8);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);

  const fetchIncidents = useCallback(async (targetPage = page) => {
    try {
      setLoading(true);
      const res = await incidentApi.getIncidents({
        page: targetPage,
        size: pageSize,
        search: searchTerm.trim() || undefined,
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
  }, [page, pageSize, searchTerm, categoryFilter, toast]);

  useEffect(() => {
    fetchIncidents(page);
  }, [page, categoryFilter]);

  // Handle Search submit
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    fetchIncidents(0);
  };

  // Client-side filtering by Status
  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      // Status filter
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'NEW' && !['SUBMITTED', 'AI_ANALYZED'].includes(inc.status)) return false;
        if (statusFilter === 'VERIFIED' && inc.status !== 'VERIFIED') return false;
        if (statusFilter === 'IN_ACTION' && !['INSPECTION_ASSIGNED', 'INSPECTING', 'INSPECTED', 'ASSIGNED', 'IN_PROGRESS'].includes(inc.status)) return false;
        if (statusFilter === 'RESOLVED' && !['PENDING_ACCEPTANCE', 'RESOLVED', 'CLOSED'].includes(inc.status)) return false;
      }

      return true;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [incidents, statusFilter]);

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
    <div className="flex flex-col gap-6 py-4">
      {/* 1. Header Banner Nghiệp vụ (Theme Sáng Chuẩn Giao Diện) */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold uppercase tracking-wide">
            <FileText className="w-4 h-4 text-blue-600" />
            <span>Quản Lý Nghiệp Vụ • RoadVision AI</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">
            Báo Cáo Sự Cố Mặt Đường
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Giám sát toàn bộ phản ánh hiện trường sự cố mặt đường tiếp nhận từ Người dân và Công tác duy tu toàn quốc.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchIncidents(page)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium border border-slate-200 transition-colors cursor-pointer"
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
            <span>Xem Bản Đồ GIS</span>
          </Link>
        </div>
      </div>

      {/* 2. Thẻ KPI Thống Kê Tổng Quan (Theme Sáng) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs text-slate-500 font-medium">Tổng số sự cố ghi nhận</span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-slate-900 font-mono">{stats.total}</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-mono font-medium">
              Hồ sơ
            </span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs text-blue-800 font-medium flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-blue-600" /> Người dân phản ánh
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-blue-700 font-mono">{stats.citizenCount}</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-mono font-medium">
              Cộng đồng
            </span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs text-amber-800 font-medium flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600" /> Đang triển khai xử lý
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-amber-700 font-mono">{stats.inActionCount}</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-mono font-medium">
              Đang làm
            </span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs text-emerald-800 font-medium flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Đã hoàn thành
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-emerald-700 font-mono">{stats.resolvedCount}</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono font-medium">
              Nghiệm thu
            </span>
          </div>
        </div>
      </div>

      {/* 3. Thanh Tìm Kiếm & Bộ Lọc Đa Tiêu Chí */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-center gap-3">
          {/* Ô Tìm Kiếm */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo mã phiếu (#RC-...), tuyến đường, địa chỉ hoặc người báo cáo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 text-xs md:text-sm rounded-lg pl-10 pr-24 py-2.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Tìm kiếm
            </button>
          </form>
        </div>

        {/* Hàng lọc Phụ: Loại hư hại & Trạng thái */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-500 font-medium mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400" /> Trạng thái:
          </span>
          {[
            { id: 'ALL', label: 'Tất cả trạng thái' },
            { id: 'NEW', label: 'Mới tiếp nhận / AI phân tích' },
            { id: 'VERIFIED', label: 'Đã xác minh' },
            { id: 'IN_ACTION', label: 'Đang khảo sát & thi công' },
            { id: 'RESOLVED', label: 'Đã hoàn thành nghiệm thu' },
          ].map((st) => (
            <button
              key={st.id}
              onClick={() => setStatusFilter(st.id)}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                statusFilter === st.id
                  ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-200'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-50 border border-slate-200/60'
              }`}
            >
              {st.label}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-2">
            <span className="text-slate-500 font-medium">Loại hư hại:</span>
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
                buttonClassName="py-1"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4. Bảng Dữ Liệu Báo Cáo Sự Cố (Theme Sáng Chuẩn Giao Diện) */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Mã Phiếu & ID</th>
                <th className="py-3 px-4">Hình Ảnh Hiện Trường</th>
                <th className="py-3 px-4">Vị Trí & Tuyến Đường</th>
                <th className="py-3 px-4">Người Phản Ánh</th>
                <th className="py-3 px-4">Loại Hư Hại & Mức Độ</th>
                <th className="py-3 px-4">Độ Tin Cậy AI</th>
                <th className="py-3 px-4">Trạng Thái Xử Lý</th>
                <th className="py-3 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RotateCcw className="w-6 h-6 animate-spin text-blue-600" />
                      <span>Đang tải danh sách báo cáo sự cố...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredIncidents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileText className="w-8 h-8 text-slate-400" />
                      <span>Không tìm thấy sự cố nào phù hợp với bộ lọc hiện tại.</span>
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
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-blue-700 group-hover:text-blue-900">
                              {inc.ticketCode || `#RC-${inc.id}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(inc.ticketCode || `#RC-${inc.id}`)}
                              className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                              title="Sao chép mã phiếu"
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
                      <td className="py-3.5 px-4">
                        <div className="relative w-16 h-12 rounded-lg bg-slate-100 overflow-hidden border border-slate-200 shrink-0">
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
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-slate-900 truncate" title={inc.address}>
                            {inc.address || 'Chưa xác định địa chỉ chi tiết'}
                          </span>
                          {inc.routeCorridor && (
                            <span className="text-[11px] text-blue-600 font-mono flex items-center gap-1 truncate">
                              <MapPin className="w-3 h-3 shrink-0 text-blue-500" />
                              {inc.routeCorridor}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Cột 4: Người phản ánh */}
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-semibold">
                          <User className="w-3 h-3 text-blue-600" />
                          <span>{inc.reporterName || 'Người dân'}</span>
                          {inc.reporterReputationScore !== undefined && (
                            <span className="text-[9px] px-1 rounded bg-blue-200 text-blue-900 font-mono">
                              {inc.reporterReputationScore}đ
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Cột 5: Loại hư hại & Mức độ */}
                      <td className="py-3.5 px-4">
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
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-12 bg-slate-200 rounded-full h-1.5 overflow-hidden">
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
                      <td className="py-3.5 px-4">
                        <StatusBadge status={inc.status} />
                      </td>

                      {/* Cột 8: Hành động */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <Link
                          to={`/incidents/${inc.id}`}
                          className="w-7.5 h-7.5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-blue-600 transition-colors shrink-0 shadow-2xs"
                          title="Xem chi tiết hồ sơ sự cố"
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
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex justify-end">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalElements={totalElements}
              pageSize={pageSize}
              onPageChange={(p) => setPage(p)}
            />
          </div>
        )}
      </div>
    </div>
  );
};
