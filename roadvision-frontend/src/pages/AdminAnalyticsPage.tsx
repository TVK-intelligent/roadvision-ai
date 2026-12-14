import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { incidentApi } from '../services/incidentApi';
import { AdminAnalyticsResponse } from '../types';
import { useToast } from '../components/Toast';
import { NATIONAL_34_PROVINCES } from '../data/national34Provinces';
import { SelectDropdown } from '../components/SelectDropdown';
import { ProvinceSelectDropdown } from '../components/ProvinceSelectDropdown';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/StatusBadge';

const CATEGORY_LABELS: Record<string, string> = {
  POTHOLE: 'Ổ gà',
  ROAD_CRACK: 'Vết nứt',
  ROAD_FLOODING: 'Ngập úng',
  ROAD_OBSTACLE: 'Chướng ngại vật',
  COMPLEX_DAMAGE: 'Đa sự cố',
};
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  FileSpreadsheet,
  MapPin,
  Radio,
  RefreshCw,
  Shield,
  TrafficCone,
  TrendingUp,
  Truck,
  Users,
  Wrench,
  X
} from 'lucide-react';

export const AdminAnalyticsPage: React.FC = () => {
  const toast = useToast();
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [timeframe, setTimeframe] = useState<string>('30d');
  const [region, setRegion] = useState<'ALL' | 'NORTH' | 'CENTRAL' | 'SOUTH'>('ALL');
  const [selectedProvinceId, setSelectedProvinceId] = useState<string>('ALL');
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Danh sách 34 Tỉnh/Thành lọc theo Miền
  const filteredProvinces = useMemo(() => {
    if (region === 'ALL') return NATIONAL_34_PROVINCES;
    return NATIONAL_34_PROVINCES.filter((p) => p.region === region);
  }, [region]);

  const fetchAnalytics = () => {
    setLoading(true);

    let districtParam = 'ALL';
    if (selectedProvinceId !== 'ALL') {
      districtParam = selectedProvinceId;
    } else if (region !== 'ALL') {
      districtParam = region;
    }

    incidentApi
      .getAdminAnalytics({ timeframe, district: districtParam })
      .then((res) => {
        setData(res.data);
      })
      .catch((err) => {
        console.error('Lỗi khi tải dữ liệu phân tích KPI:', err);
        toast.error('Không thể tải dữ liệu thống kê lúc này.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchAnalytics();
  }, [timeframe, region, selectedProvinceId]);

  const handleExportGeoJson = async () => {
    try {
      setIsExporting(true);
      const res = await incidentApi.exportGeoJson();
      const blob =
        res.data instanceof Blob
          ? res.data
          : new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/geo+json' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `roadvision_incidents_export_${new Date().toISOString().slice(0, 10)}.geojson`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã tải xuống tệp dữ liệu bản đồ (GeoJSON)!', 'Xuất dữ liệu');
    } catch {
      toast.error('Chưa thể xuất tệp dữ liệu bản đồ lúc này');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const res = await incidentApi.exportExcel();
      const blob =
        res.data instanceof Blob
          ? res.data
          : new Blob([res.data], {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `roadvision_bao_cao_su_co_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã tải xuống báo cáo Excel (.xlsx) định dạng chuẩn!', 'Xuất báo cáo');
    } catch {
      toast.error('Chưa thể xuất báo cáo Excel lúc này');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const total = data?.totalIncidents || 0;
  const growthPercent = data?.totalGrowthPercent ?? 0;
  const triageCount = data?.triagePendingCount || 0;
  const inProgressCount = data?.inProgressCount || 0;
  const activeCrews = data?.activeCrewsCount ?? 0;
  const resolvedCount = data?.resolvedCount || 0;
  const clearanceRate = data?.clearanceRatePercent ?? 0;
  const meanResolution = data?.meanResolutionHours ?? 0;

  const categorySpectrum = [
    { key: 'POTHOLE', label: 'Ổ gà / Hố sụt', color: 'bg-blue-600', textColor: 'text-blue-600', count: data?.categoryCounts?.POTHOLE || 0, pct: data?.categoryPercentages?.POTHOLE || 0 },
    { key: 'ROAD_CRACK', label: 'Vết nứt mặt đường', color: 'bg-sky-500', textColor: 'text-sky-500', count: data?.categoryCounts?.ROAD_CRACK || 0, pct: data?.categoryPercentages?.ROAD_CRACK || 0 },
    { key: 'ROAD_FLOODING', label: 'Ngập úng', color: 'bg-rose-500', textColor: 'text-rose-500', count: data?.categoryCounts?.ROAD_FLOODING || 0, pct: data?.categoryPercentages?.ROAD_FLOODING || 0 },
    { key: 'ROAD_OBSTACLE', label: 'Chướng ngại vật', color: 'bg-amber-500', textColor: 'text-amber-500', count: data?.categoryCounts?.ROAD_OBSTACLE || 0, pct: data?.categoryPercentages?.ROAD_OBSTACLE || 0 },
    { key: 'COMPLEX_DAMAGE', label: 'Hư hỏng phức hợp', color: 'bg-violet-600', textColor: 'text-violet-600', count: data?.categoryCounts?.COMPLEX_DAMAGE || 0, pct: data?.categoryPercentages?.COMPLEX_DAMAGE || 0 },
  ];

  const stream = data?.telemetricStream || [];
  const maxVal = Math.max(1, ...stream.flatMap((s) => [s.aiSensorCount, s.citizenReportCount]));

  const getCoordinates = (type: 'ai' | 'cit') => {
    if (stream.length === 0) return [];
    return stream.map((pt, idx) => {
      const x = stream.length > 1 ? (idx / (stream.length - 1)) * 700 : 350;
      const count = type === 'ai' ? pt.aiSensorCount : pt.citizenReportCount;
      const y = 145 - (count / maxVal) * 120;
      return { x, y, count };
    });
  };

  const aiCoords = getCoordinates('ai');
  const citCoords = getCoordinates('cit');

  const buildPath = (coords: Array<{ x: number; y: number }>) => {
    if (coords.length === 0) return 'M0,145 L700,145';
    let d = `M ${coords[0].x},${coords[0].y}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cp1x = prev.x + (curr.x - prev.x) / 2;
      const cp1y = prev.y;
      const cp2x = prev.x + (curr.x - prev.x) / 2;
      const cp2y = curr.y;
      d += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${curr.x},${curr.y}`;
    }
    return d;
  };

  const aiLineD = buildPath(aiCoords);
  const aiAreaD = `${aiLineD} L 700,160 L 0,160 Z`;
  const citLineD = buildPath(citCoords);
  const citAreaD = `${citLineD} L 700,160 L 0,160 Z`;

  return (
    <div className="flex flex-col gap-5 pb-24">
      {/* 1. HEADER BANNER ĐỒNG BỘ */}
      <PageHeader
        eyebrow="Thống kê & hiệu suất xử lý"
        eyebrowIcon={<BarChart3 className="w-4 h-4 text-indigo-600" />}
        eyebrowClassName="text-indigo-700"
        title="Thống kê & báo cáo chất lượng xử lý"
        description="Theo dõi số lượng sự cố tiếp nhận, tiến độ sửa chữa và thời gian xử lý trên cả 34 tỉnh/thành."
        rightContent={
          <>
            <button
              type="button"
              onClick={fetchAnalytics}
              title="Làm mới dữ liệu"
              className="p-2 bg-white hover:bg-slate-50 text-slate-600 rounded-lg border border-slate-300 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleExportGeoJson}
              disabled={isExporting}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-300 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-blue-600" />
              <span>{isExporting ? 'Đang xuất...' : 'Xuất GeoJSON'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Xuất Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>In báo cáo</span>
            </button>
          </>
        }
      />

      {/* 2. DẢI 5 THẺ CHỈ SỐ KPI VẬN HÀNH CHUẨN (ENTERPRISE SAAS) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Card 1: Tổng số sự cố */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-slate-400 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Tổng số sự cố</span>
            <TrafficCone className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {total.toLocaleString()} vụ
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1 tabular-nums truncate">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 shrink-0" strokeWidth={1.75} />
            <span className="font-semibold text-emerald-600">+{growthPercent}%</span>
            <span>so kỳ trước</span>
          </div>
        </div>

        {/* Card 2: Chờ kiểm tra */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-rose-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Chờ kiểm tra</span>
            <Clock className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {triageCount} vụ
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
            <span>Chờ phân công xử lý</span>
          </div>
        </div>

        {/* Card 3: Đang thi công */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-amber-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Đang thi công</span>
            <Wrench className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {inProgressCount} vụ
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1 tabular-nums truncate">
            <Truck className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
            <span>{activeCrews} đội đang làm việc</span>
          </div>
        </div>

        {/* Card 4: Đã hoàn tất */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-emerald-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Đã sửa chữa xong</span>
            <CheckCircle2 className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {resolvedCount.toLocaleString()} vụ
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1 tabular-nums truncate">
            <span className="font-semibold text-emerald-600">{clearanceRate}%</span>
            <span>tỷ lệ hoàn thành</span>
          </div>
        </div>

        {/* Card 5: Thời gian khắc phục trung bình */}
        <div className="h-full p-4 rounded-lg bg-white border border-slate-200 border-t-2 border-t-blue-500 hover:shadow-xs transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-600 truncate">Thời gian sửa TB</span>
            <Activity className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap mt-2 leading-tight">
            {meanResolution} giờ
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1 truncate">
            <Shield className="w-3.5 h-3.5 text-blue-500 shrink-0" strokeWidth={1.75} />
            <span className="font-medium text-slate-600">Đúng tiến độ mục tiêu</span>
          </div>
        </div>
      </div>

      {/* 3. THANH BỘ LỌC ĐIỀU HÀNH COMPACT DUY NHẤT (Chuẩn 34 Tỉnh/Thành) */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-xs flex flex-col gap-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end text-xs">
          {/* 1. Chọn Miền / Khu vực */}
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Khu vực
            </label>
            <SelectDropdown
              value={region}
              onChange={(val) => {
                setRegion(val as any);
                setSelectedProvinceId('ALL');
              }}
              options={[
                { value: 'ALL', label: '🌐 Toàn quốc' },
                { value: 'NORTH', label: 'Miền Bắc' },
                { value: 'CENTRAL', label: 'Miền Trung' },
                { value: 'SOUTH', label: 'Miền Nam' },
              ]}
            />
          </div>

          {/* 2. Chọn Tỉnh / Thành phố */}
          <div className="lg:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Tỉnh / Thành phố
            </label>
            <ProvinceSelectDropdown
              value={selectedProvinceId}
              onChange={setSelectedProvinceId}
              regionFilter={region}
              provinces={filteredProvinces}
            />
          </div>

          {/* 3. Khoảng thời gian (Segmented Control) */}
          <div className="lg:col-span-5 flex flex-col justify-end">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Khoảng thời gian báo cáo
            </label>
            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setTimeframe('today')}
                className={`flex-1 py-1 px-3 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  timeframe === 'today'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('7d')}
                className={`flex-1 py-1 px-3 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  timeframe === '7d'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                7 ngày qua
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('30d')}
                className={`flex-1 py-1 px-2.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  timeframe === '30d'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                30 ngày
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('all')}
                className={`flex-1 py-1 px-2.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  timeframe === 'all'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tất cả
              </button>
            </div>
          </div>
        </div>

        {/* Dòng tóm tắt nhanh */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>
              Phạm vi: <strong className="text-slate-900 font-bold">
                {selectedProvinceId !== 'ALL'
                  ? NATIONAL_34_PROVINCES.find((p) => p.id === selectedProvinceId)?.name || selectedProvinceId
                  : region === 'ALL'
                  ? 'Toàn quốc (34 Tỉnh/Thành)'
                  : region === 'NORTH'
                  ? 'Miền Bắc'
                  : region === 'CENTRAL'
                  ? 'Miền Trung'
                  : 'Miền Nam'}
              </strong>
            </span>
            <span>•</span>
            <span>
              Thời gian: <strong className="text-blue-700 font-bold">
                {timeframe === 'today' ? 'Hôm nay' : timeframe === '7d' ? '7 ngày gần nhất' : timeframe === 'all' ? 'Tất cả thời gian' : '30 ngày qua'}
              </strong>
            </span>
            <span>•</span>
            <span>
              Tổng cộng: <strong className="text-slate-900 font-bold">{total}</strong> sự cố ghi nhận
            </span>

            {(region !== 'ALL' || selectedProvinceId !== 'ALL' || timeframe !== '30d') && (
              <button
                type="button"
                onClick={() => {
                  setRegion('ALL');
                  setSelectedProvinceId('ALL');
                  setTimeframe('30d');
                }}
                className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Đặt lại mặc định</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4. BỐ CỤC NỘI DUNG CHÍNH (8 CỘT - 4 CỘT) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* CỘT TRÁI (8 CỘT): Biểu đồ luồng viễn trắc + Phổ danh mục + Danh sách vé khẩn cấp */}
        <div className="xl:col-span-8 flex flex-col gap-6">
          {/* SECTION 1: Telemetric Verification Stream (Dual Area SVG Chart) */}
          <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Biểu đồ theo thời gian
                </span>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">
                  Xu hướng tiếp nhận & hoàn thành xử lý sự cố
                </h2>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-blue-600"></span>
                  <span className="text-slate-800">Sự cố tiếp nhận</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-sky-500"></span>
                  <span className="text-slate-600">Đã sửa xong</span>
                </div>
              </div>
            </div>

            {/* SVG Dual Area Chart */}
            <div className="relative w-full h-56 bg-slate-50/70 rounded-lg p-4 flex flex-col justify-end overflow-hidden border border-slate-200">
              <svg className="w-full h-44 overflow-visible" fill="none" preserveAspectRatio="none" viewBox="0 0 700 160">
                {/* Lưới tọa độ ngang */}
                <line stroke="#cbd5e1" strokeDasharray="4 4" strokeOpacity="0.4" x1="0" x2="700" y1="10" y2="10" />
                <line stroke="#cbd5e1" strokeDasharray="4 4" strokeOpacity="0.4" x1="0" x2="700" y1="50" y2="50" />
                <line stroke="#cbd5e1" strokeDasharray="4 4" strokeOpacity="0.4" x1="0" x2="700" y1="90" y2="90" />
                <line stroke="#cbd5e1" strokeDasharray="4 4" strokeOpacity="0.4" x1="0" x2="700" y1="130" y2="130" />

                {/* AI Stream Area Fill */}
                <path
                  d={aiAreaD}
                  fill="rgba(37, 99, 235, 0.12)"
                />
                {/* AI Stream Curve Stroke */}
                <path
                  d={aiLineD}
                  stroke="#2563eb"
                  strokeWidth="2.5"
                />

                {/* Citizen Stream Fill */}
                <path
                  d={citAreaD}
                  fill="rgba(14, 165, 233, 0.12)"
                />
                {/* Citizen Stream Curve Stroke */}
                <path
                  d={citLineD}
                  stroke="#0ea5e9"
                  strokeDasharray="4 2"
                  strokeWidth="2"
                />

                {/* Interactive Anchor Points */}
                {aiCoords.map((c, i) => (
                  <circle
                    key={`ai-${i}`}
                    className="fill-white stroke-blue-600 cursor-pointer hover:r-5 transition-all"
                    cx={c.x}
                    cy={c.y}
                    r="4"
                    strokeWidth="2.5"
                  >
                    <title>{`${stream[i]?.timeLabel}: ${c.count} sự cố tiếp nhận`}</title>
                  </circle>
                ))}
                {citCoords.map((c, i) => (
                  <circle
                    key={`cit-${i}`}
                    className="fill-white stroke-sky-500 cursor-pointer hover:r-4 transition-all"
                    cx={c.x}
                    cy={c.y}
                    r="3"
                    strokeWidth="2"
                  >
                    <title>{`${stream[i]?.timeLabel}: ${c.count} sự cố đã nghiệm thu`}</title>
                  </circle>
                ))}
              </svg>

              {/* Trục mốc thời gian */}
              <div className="flex justify-between items-center pt-2 font-mono text-[11px] text-slate-500 font-medium">
                {stream.length > 0 ? (
                  stream.map((s, idx) => (
                    <span
                      key={idx}
                      className={
                        idx === stream.length - 1
                          ? 'text-rose-600 font-bold'
                          : idx === 2
                          ? 'text-blue-600 font-bold'
                          : idx === 4
                          ? 'text-slate-800 font-bold'
                          : ''
                      }
                    >
                      {s.timeLabel}
                    </span>
                  ))
                ) : (
                  <>
                    <span>00:00</span>
                    <span>04:00</span>
                    <span className="text-blue-600 font-bold">08:00 (Cao điểm)</span>
                    <span>12:00</span>
                    <span className="text-slate-800 font-bold">16:00 (Tan tầm)</span>
                    <span>20:00</span>
                    <span className="text-rose-600 font-bold">Hiện tại</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 2: Danh sách vé khẩn cấp cần kiểm tra */}
          <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-600">
                  Ưu tiên xử lý
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  Các sự cố cần kiểm tra và xử lý gấp
                </h3>
              </div>
              <Link
                to="/dispatch"
                className="text-xs text-blue-600 font-semibold hover:underline flex items-center gap-1"
              >
                <span>Xem tất cả sự cố</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-medium uppercase text-[10px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Mã phiếu</th>
                    <th className="py-2.5 px-3">Địa chỉ / Vị trí</th>
                    <th className="py-2.5 px-3">Loại hư hỏng</th>
                    <th className="py-2.5 px-3">Nguồn báo</th>
                    <th className="py-2.5 px-3">Trạng thái</th>
                    <th className="py-2.5 px-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.urgentIncidents && data.urgentIncidents.length > 0 ? (
                    data.urgentIncidents.map((inc) => (
                      <tr key={inc.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {inc.ticketCode?.startsWith('#') ? inc.ticketCode : `#${inc.ticketCode}`}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-800 max-w-[200px] truncate" title={inc.address}>
                          {inc.address || 'Chưa cập nhật'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-medium">
                            {CATEGORY_LABELS[inc.category] || inc.category}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap tabular-nums">
                          {inc.aiDetection ? (
                            <span className="inline-flex items-center gap-1 text-slate-700 font-medium text-xs">
                              <Cpu className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
                              Nhận diện AI ({Math.round(inc.aiDetection.confidence * 100)}%)
                            </span>
                          ) : (
                            <span className="text-xs">Người dân báo</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {inc.flag === 'DISPUTED' ? (
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold text-[11px]">
                              Khiếu nại
                            </span>
                          ) : inc.flag === 'NEEDS_MANUAL_REVIEW' ? (
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold text-[11px]">
                              Cần duyệt
                            </span>
                          ) : (
                            <StatusBadge status={inc.status} />
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <Link
                            to={`/incidents/${inc.id}`}
                            className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded border border-slate-200 transition-colors inline-flex items-center"
                            title="Xem chi tiết sự cố"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 font-medium">
                        Hiện chưa có sự cố nào cần xử lý gấp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI (4 CỘT): Phổ phân bổ hư hại + Phím tắt điều hành */}
        <div className="xl:col-span-4 flex flex-col gap-6">
          {/* Card 1: Phổ phân bổ danh mục sự cố */}
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Phân loại sự cố
              </span>
              <span className="text-xs font-bold text-slate-700">
                {total} phiếu ghi nhận
              </span>
            </div>

            <h3 className="text-sm font-bold text-slate-900">
              Tỷ lệ các loại hư hỏng
            </h3>

            {/* Thanh màu tỷ lệ tổng hợp */}
            <div className="w-full h-3 rounded-full flex overflow-hidden bg-slate-100 my-0.5">
              {categorySpectrum.map((cat) => (
                <div
                  key={cat.key}
                  className={`${cat.color} h-full transition-all`}
                  style={{ width: `${cat.pct}%` }}
                  title={`${cat.label}: ${cat.pct}% (${cat.count} vụ)`}
                />
              ))}
            </div>

            {/* Danh sách chi tiết từng loại sự cố */}
            <div className="flex flex-col divide-y divide-slate-100 text-xs">
              {categorySpectrum.map((cat) => (
                <div key={cat.key} className="py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${cat.color} shrink-0`}></span>
                    <span className="text-slate-700 font-medium">{cat.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">{cat.count} vụ</span>
                    <span className={`font-bold px-1.5 py-0.5 rounded text-[11px] ${cat.textColor} bg-slate-50 border border-slate-200`}>
                      {cat.pct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Card 2: Quick Links to Operational Modules */}
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col gap-3">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Truy cập nhanh
            </h4>
            <div className="flex flex-col gap-2">
              <Link
                to="/dispatch"
                className="p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800 border border-slate-200"
              >
                <div className="flex items-center gap-2.5">
                  <TrafficCone className="w-4 h-4 text-rose-600" />
                  <span>Hàng đợi điều phối sự cố</span>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </Link>

              <Link
                to="/admin/teams"
                className="p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800 border border-slate-200"
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>Quản lý tổ đội & nhân sự (34 tỉnh thành)</span>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </Link>

              <Link
                to="/map"
                className="p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800 border border-slate-200"
              >
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  <span>Bản đồ sự cố toàn quốc</span>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
