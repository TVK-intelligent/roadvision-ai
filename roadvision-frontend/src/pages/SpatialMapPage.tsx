import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, Circle, CircleMarker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { incidentApi } from '../services/incidentApi';
import { Incident } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { PageHeader } from '../components/ui/PageHeader';
import {
  MapAutoResize,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  VIETNAM_CENTER,
  VIETNAM_MAX_BOUNDS,
} from '../components/map/mapHelpers';
import {
  DEFAULT_AREA_TARGET,
  MapAreaFlyToController,
  MapAreaSearchBox,
  MapAreaTarget,
  VietnamMaskLayer,
} from '../components/map/VietnamFocusOverlay';
import { HeatmapLayer, HeatmapMode } from '../components/map/HeatmapLayer';
import {
  MapPin,
  Search,
  Eye,
  Flame,
  Crosshair,
  Layers,
  Loader2,
} from 'lucide-react';
import { useToast } from '../components/Toast';

// Marker GIS chuyên nghiệp, chuẩn màu, không dùng emoji, không nhấp nháy liên tục
const createCustomIcon = (category: string, status: string) => {
  let bgColor = '#dc2626'; // Đỏ: Ổ gà

  if (status === 'RESOLVED' || status === 'CLOSED') {
    bgColor = '#16a34a'; // Xanh lá: Đã khắc phục / Đóng
  } else if (category === 'ROAD_CRACK') {
    bgColor = '#d97706'; // Vàng cam: Nứt mặt đường
  } else if (category === 'ROAD_FLOODING') {
    bgColor = '#2563eb'; // Xanh dương: Ngập úng
  } else if (category === 'ROAD_OBSTACLE' || category === 'COMPLEX_DAMAGE' || category === 'OTHER') {
    bgColor = '#475569'; // Slate: Vật cản / Khác
  }

  const html = `
    <div style="display: flex; align-items: center; justify-content: center;">
      <div style="width: 20px; height: 20px; border-radius: 50%; background-color: ${bgColor}; border: 2.5px solid #ffffff; box-shadow: 0 1px 3px rgba(0,0,0,0.35);"></div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-map-marker',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -10],
  });
};

// Component con hỗ trợ di chuyển tâm bản đồ mượt mà khi chọn từ danh sách
const MapFlyTo: React.FC<{ center: [number, number] | null }> = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo(center, 16, { duration: 1.2 });
    }
  }, [center, map]);
  return null;
};

const createClusterIcon = (count: number) =>
  L.divIcon({
    html: `<div style="width:34px;height:34px;border-radius:9999px;background:#1d4ed8;color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);">${count}</div>`,
    className: 'custom-map-cluster-marker',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });

const ClusteredMarkers: React.FC<{
  incidents: Incident[];
  onSelect: (inc: Incident) => void;
}> = ({ incidents, onSelect }) => {
  const map = useMap();
  const [zoom, setZoom] = useState<number>(() => map.getZoom());

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
  });

  const validIncidents = useMemo(
    () =>
      incidents.filter((inc) => {
        const lat = Number(inc.latitude);
        const lng = Number(inc.longitude);
        return !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;
      }),
    [incidents]
  );

  const clustered = useMemo(() => {
    if (zoom >= 13 || validIncidents.length <= 35) {
      return validIncidents.map((inc) => ({
        key: `inc-${inc.id}`,
        lat: Number(inc.latitude),
        lng: Number(inc.longitude),
        items: [inc],
      }));
    }

    const cellDeg = Math.max(0.02, 0.35 / Math.pow(2, Math.max(0, zoom - 6)));
    const buckets = new Map<string, Incident[]>();
    for (const inc of validIncidents) {
      const lat = Number(inc.latitude);
      const lng = Number(inc.longitude);
      const gx = Math.floor(lat / cellDeg);
      const gy = Math.floor(lng / cellDeg);
      const key = `${gx}:${gy}`;
      const list = buckets.get(key) || [];
      list.push(inc);
      buckets.set(key, list);
    }

    return Array.from(buckets.entries()).map(([key, items]) => {
      const lat = items.reduce((s, x) => s + Number(x.latitude), 0) / items.length;
      const lng = items.reduce((s, x) => s + Number(x.longitude), 0) / items.length;
      return { key, lat, lng, items };
    });
  }, [validIncidents, zoom]);

  return (
    <>
      {clustered.map((group) => {
        if (group.items.length > 1) {
          return (
            <Marker
              key={group.key}
              position={[group.lat, group.lng]}
              icon={createClusterIcon(group.items.length)}
              eventHandlers={{
                click: () => map.flyTo([group.lat, group.lng], Math.min(zoom + 3, 15), { duration: 0.6 }),
              }}
            />
          );
        }

        const inc = group.items[0];
        return (
          <Marker
            key={inc.id}
            position={[Number(inc.latitude), Number(inc.longitude)]}
            icon={createCustomIcon(inc.category, inc.status)}
            eventHandlers={{
              click: () => onSelect(inc),
            }}
          >
            <Popup>
              <div className="flex flex-col gap-2 max-w-[240px] p-0.5">
                <img
                  src={inc.imageUrl}
                  alt={inc.ticketCode}
                  className="w-full h-28 object-cover rounded-md border border-slate-200"
                />
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-xs font-semibold text-blue-700">
                    {inc.ticketCode}
                  </span>
                  <StatusBadge status={inc.status} />
                </div>
                <div className="text-xs font-semibold text-slate-900 line-clamp-2">
                  {inc.title}
                </div>
                <div className="text-[11px] text-slate-500">{inc.address}</div>
                <Link
                  to={`/incidents/${inc.id}`}
                  className="mt-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 !text-white font-semibold text-xs hover:bg-blue-700 transition-colors shadow-xs"
                >
                  <Eye className="w-3.5 h-3.5 !text-white" />
                  <span className="!text-white">Xem chi tiết</span>
                </Link>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
};

export const SpatialMapPage: React.FC = () => {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [activeCenter, setActiveCenter] = useState<[number, number] | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const toast = useToast();
  const [showHeatmap, setShowHeatmap] = useState<boolean>(false);
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('RISK');
  const [mapStyle, setMapStyle] = useState<'STREET' | 'SATELLITE'>('STREET');
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [locatingMe, setLocatingMe] = useState<boolean>(false);
  const [areaTarget, setAreaTarget] = useState<MapAreaTarget>(DEFAULT_AREA_TARGET);
  const [areaTrigger, setAreaTrigger] = useState<number>(0);

  const nearbyOpenCount = useMemo(() => {
    if (!userLocation) return 0;
    const [uLat, uLng] = userLocation;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    return incidents.filter((inc) => {
      if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(inc.status)) return false;
      const lat = Number(inc.latitude);
      const lng = Number(inc.longitude);
      if (isNaN(lat) || isNaN(lng)) return false;
      const dLat = toRad(lat - uLat);
      const dLng = toRad(lng - uLng);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(uLat)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
      const distKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return distKm <= 2.0;
    }).length;
  }, [userLocation, incidents]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      toast.warning('Trình duyệt của bạn không hỗ trợ định vị GPS');
      return;
    }
    setLocatingMe(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setUserLocation(coords);
        setActiveCenter(null);
        setAreaTarget({ id: 'MY_LOCATION', label: 'Vị trí của bạn', center: coords, zoom: 14.5 });
        setAreaTrigger((n) => n + 1);
        setLocatingMe(false);
        toast.success('Đã định vị vị trí hiện tại của bạn');
      },
      () => {
        setLocatingMe(false);
        toast.warning('Bạn chưa cấp quyền vị trí hoặc thiết bị không xác định được GPS');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  useEffect(() => {
    incidentApi
      .getPublicMapIncidents()
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          const validData = res.data.filter((item) => item.status !== 'REJECTED');
          setIncidents(validData);
        }
      })
      .catch(() => {
        setIncidents([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredIncidents = incidents.filter((item) => {
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchText =
        item.title?.toLowerCase().includes(q) ||
        item.ticketCode?.toLowerCase().includes(q) ||
        item.address?.toLowerCase().includes(q);
      if (!matchText) return false;
    }

    if (item.status === 'REJECTED') return false;

    const pendingStatuses = ['SUBMITTED', 'AI_ANALYZED', 'VERIFIED'];
    const workingStatuses = [
      'INSPECTION_ASSIGNED',
      'INSPECTING',
      'INSPECTED',
      'ASSIGNED',
      'IN_PROGRESS',
      'PENDING_ACCEPTANCE',
      'PENDING_INSPECTION',
      'REWORK_REQUIRED',
    ];
    const doneStatuses = ['RESOLVED', 'CLOSED'];

    if (selectedStatus === 'PENDING') {
      if (!pendingStatuses.includes(item.status)) return false;
    } else if (selectedStatus === 'WORKING') {
      if (!workingStatuses.includes(item.status)) return false;
    } else if (selectedStatus === 'DONE') {
      if (!doneStatuses.includes(item.status)) return false;
    }

    if (selectedCategory !== 'ALL' && item.category !== selectedCategory) {
      return false;
    }

    return true;
  });

  const stats = {
    total: incidents.length,
    potholes: incidents.filter((i) => i.category === 'POTHOLE').length,
    cracks: incidents.filter((i) => i.category === 'ROAD_CRACK').length,
    resolved: incidents.filter((i) => i.status === 'RESOLVED' || i.status === 'CLOSED').length,
  };

  const defaultPosition: [number, number] =
    incidents.length > 0 && !isNaN(Number(incidents[0].latitude)) && !isNaN(Number(incidents[0].longitude))
      ? [Number(incidents[0].latitude), Number(incidents[0].longitude)]
      : [20.436036, 105.904596];

  return (
    <div className="flex flex-col gap-4">
      {/* Header Banner đồng bộ */}
      <PageHeader
        eyebrow="Bản đồ trực tuyến"
        eyebrowIcon={<MapPin className="w-4 h-4 text-blue-600" />}
        eyebrowClassName="text-blue-700"
        title="Bản đồ sự cố đường bộ"
        description="Xem các điểm đường hư hỏng đang được phản ánh và tiến độ sửa chữa xung quanh khu vực bạn quan tâm."
        rightContent={
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-center">
              <div className="text-base font-bold text-slate-900 font-mono">{stats.total}</div>
              <div className="text-[11px] text-slate-500 font-medium">Tổng sự cố</div>
            </div>
            <div className="bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-center">
              <div className="text-base font-bold text-rose-600 font-mono">{stats.potholes}</div>
              <div className="text-[11px] text-slate-500 font-medium">Ổ gà</div>
            </div>
            <div className="bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-center">
              <div className="text-base font-bold text-amber-600 font-mono">{stats.cracks}</div>
              <div className="text-[11px] text-slate-500 font-medium">Nứt mặt đường</div>
            </div>
            <div className="bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-center">
              <div className="text-base font-bold text-emerald-600 font-mono">{stats.resolved}</div>
              <div className="text-[11px] text-slate-500 font-medium">Đã sửa xong</div>
            </div>
          </div>
        }
      />

      {/* Bố cục chính: Cột Danh sách bên trái & Bản đồ GIS bên phải */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-260px)] min-h-[540px]">
        {/* Danh mục bên trái (4 cột) */}
        <div className="lg:col-span-4 bg-white rounded-lg border border-slate-200 shadow-xs flex flex-col overflow-hidden">
          {/* Hộp tìm kiếm và lọc */}
          <div className="p-3.5 border-b border-slate-200 flex flex-col gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Tìm theo mã phản ánh, tên đường..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-slate-900"
              />
            </div>

            {/* Bộ lọc trạng thái */}
            <div className="flex items-center gap-1 overflow-x-auto text-xs pb-0.5">
              <button
                onClick={() => setSelectedStatus('ALL')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedStatus === 'ALL'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                Tất cả ({incidents.length})
              </button>
              <button
                onClick={() => setSelectedStatus('PENDING')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedStatus === 'PENDING'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                Chờ duyệt
              </button>
              <button
                onClick={() => setSelectedStatus('WORKING')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedStatus === 'WORKING'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                Đang xử lý
              </button>
              <button
                onClick={() => setSelectedStatus('DONE')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedStatus === 'DONE'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                Đã sửa xong
              </button>
            </div>

            {/* Bộ lọc phân loại sự cố */}
            <div className="flex items-center gap-1 overflow-x-auto text-xs pt-1 border-t border-slate-100">
              {[
                { key: 'ALL', label: 'Tất cả loại' },
                { key: 'POTHOLE', label: 'Ổ gà' },
                { key: 'ROAD_CRACK', label: 'Vết nứt' },
                { key: 'ROAD_FLOODING', label: 'Ngập úng' },
                { key: 'ROAD_OBSTACLE', label: 'Vật cản' },
                { key: 'COMPLEX_DAMAGE', label: 'Đa sự cố' },
              ].map((cat) => (
                <button
                  key={cat.key}
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`px-2 py-0.5 rounded-md whitespace-nowrap text-[11px] transition-colors ${
                    selectedCategory === cat.key
                      ? 'bg-slate-900 text-white font-medium'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Danh sách cuộn các điểm */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">Đang tải bản đồ sự cố...</div>
            ) : filteredIncidents.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Không có sự cố nào phù hợp với tìm kiếm của bạn
              </div>
            ) : (
              filteredIncidents.map((inc) => (
                <div
                  key={inc.id}
                  onClick={() => {
                    setSelectedIncident(inc);
                    setActiveCenter([Number(inc.latitude), Number(inc.longitude)]);
                  }}
                  className={`p-2.5 rounded-md cursor-pointer transition-colors flex gap-2.5 hover:bg-slate-50 ${
                    selectedIncident?.id === inc.id
                      ? 'bg-blue-50/70 border border-blue-200'
                      : ''
                  }`}
                >
                  <img
                    src={inc.imageUrl}
                    alt={inc.ticketCode}
                    className="w-14 h-14 rounded-md object-cover shrink-0 border border-slate-200"
                  />
                  <div className="flex-1 flex flex-col justify-between overflow-hidden">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-xs font-semibold text-blue-700">
                        {inc.ticketCode}
                      </span>
                      <StatusBadge status={inc.status} />
                    </div>
                    <div className="text-xs font-medium text-slate-900 truncate">
                      {inc.title}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate max-w-[140px]">{inc.address}</span>
                      {inc.aiDetection && (
                        <span className="font-mono font-medium text-slate-700">
                          {(inc.aiDetection.confidence * 100).toFixed(0)}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bản đồ GIS bên phải (8 cột) */}
        <div className="lg:col-span-8 bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden relative z-0 isolate">
          <MapContainer
            center={VIETNAM_CENTER}
            zoom={6.5}
            minZoom={5}
            zoomSnap={0.25}
            maxBounds={VIETNAM_MAX_BOUNDS}
            maxBoundsViscosity={0.7}
            scrollWheelZoom={true}
            attributionControl={false}
            style={{ height: '100%', width: '100%' }}
          >
            <MapAutoResize />
            <TileLayer
              key={mapStyle}
              attribution={OSM_ATTRIBUTION}
              url={
                mapStyle === 'SATELLITE'
                  ? 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&hl=vi'
                  : OSM_TILE_URL
              }
              maxZoom={19}
            />

            {areaTarget.id === 'ALL' && <VietnamMaskLayer />}
            <MapAreaFlyToController target={areaTarget} trigger={areaTrigger} />
            <MapFlyTo center={activeCenter} />

            {userLocation && (
              <>
                <Circle
                  center={userLocation}
                  radius={2000}
                  pathOptions={{
                    color: '#2563eb',
                    weight: 1.5,
                    dashArray: '5 4',
                    fillColor: '#3b82f6',
                    fillOpacity: 0.08,
                  }}
                />
                <CircleMarker
                  center={userLocation}
                  radius={7}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 3,
                    fillColor: '#2563eb',
                    fillOpacity: 1,
                  }}
                >
                  <Popup>
                    <div className="text-xs font-semibold text-slate-900">
                      Vị trí hiện tại của bạn
                      <div className="text-[11px] font-normal text-slate-600 mt-0.5">
                        Có <strong className="text-rose-600">{nearbyOpenCount}</strong> sự cố đang mở trong bán kính 2 km
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              </>
            )}

            <HeatmapLayer incidents={filteredIncidents} visible={showHeatmap} mode={heatmapMode} />

            <ClusteredMarkers incidents={filteredIncidents} onSelect={setSelectedIncident} />
          </MapContainer>

          {/* Bộ điều khiển Tìm kiếm khu vực + Bản đồ nhiệt 2 chế độ */}
          <div className="absolute top-3 right-3 z-[400] flex flex-col items-end gap-1.5">
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <MapAreaSearchBox
                selectedTarget={areaTarget}
                onSelect={(next) => {
                  setActiveCenter(null);
                  setSelectedIncident(null);
                  setAreaTarget(next);
                  setAreaTrigger((n) => n + 1);
                }}
              />

              <button
                type="button"
                onClick={handleLocateMe}
                disabled={locatingMe}
                className={`px-2.5 py-2 rounded-lg text-xs font-semibold shadow-md border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  userLocation
                    ? 'bg-blue-600 text-white border-blue-700'
                    : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
                }`}
                title="Định vị vị trí của tôi và kiểm tra sự cố trong bán kính 2 km"
              >
                {locatingMe ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                ) : (
                  <Crosshair className={`w-4 h-4 ${userLocation ? 'text-white' : 'text-blue-600'}`} />
                )}
                <span className="hidden sm:inline">Vị trí của tôi</span>
              </button>

              <button
                type="button"
                onClick={() => setMapStyle((prev) => (prev === 'STREET' ? 'SATELLITE' : 'STREET'))}
                className={`px-2.5 py-2 rounded-lg text-xs font-semibold shadow-md border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  mapStyle === 'SATELLITE'
                    ? 'bg-slate-800 text-white border-slate-900'
                    : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
                }`}
                title="Chuyển đổi giữa bản đồ đường phố và ảnh vệ tinh"
              >
                <Layers className="w-4 h-4" />
                <span className="hidden sm:inline">{mapStyle === 'SATELLITE' ? 'Đường phố' : 'Vệ tinh'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowHeatmap((prev) => !prev)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold shadow-md border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  showHeatmap
                    ? 'bg-gradient-to-r from-orange-600 to-rose-600 text-white border-rose-700'
                    : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
                }`}
                title="Bật/tắt lớp bản đồ nhiệt các sự cố đang mở"
              >
                <Flame className={`w-4 h-4 ${showHeatmap ? 'text-amber-200' : 'text-orange-500'}`} />
                <span>{showHeatmap ? 'Đang bật Bản đồ nhiệt' : 'Bản đồ nhiệt'}</span>
              </button>
            </div>

            {userLocation && (
              <div className="bg-blue-600/95 text-white px-3 py-1.5 rounded-lg shadow-md text-[11px] font-semibold flex items-center gap-2">
                <span>Quanh bạn (2 km): {nearbyOpenCount} sự cố đang mở</span>
                <button
                  type="button"
                  onClick={() => setUserLocation(null)}
                  className="text-blue-100 hover:text-white underline cursor-pointer"
                >
                  Ẩn
                </button>
              </div>
            )}

            {showHeatmap && (
              <div className="bg-white/95 backdrop-blur-xs p-1 rounded-lg shadow-md border border-slate-200 flex items-center gap-1 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setHeatmapMode('RISK')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    heatmapMode === 'RISK'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                  style={heatmapMode === 'RISK' ? { color: '#ffffff' } : { color: '#1e293b' }}
                  title="Tính theo mức độ nghiêm trọng (CRITICAL vẫn nổi bật dù đứng lẻ)"
                >
                  Theo rủi ro
                </button>
                <button
                  type="button"
                  onClick={() => setHeatmapMode('DENSITY')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    heatmapMode === 'DENSITY'
                      ? 'bg-orange-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                  style={heatmapMode === 'DENSITY' ? { color: '#ffffff' } : { color: '#1e293b' }}
                  title="Mật độ thuần: chỉ khi nhiều sự cố tụ cụm gần nhau mới bùng màu đỏ"
                >
                  Theo mật độ
                </button>
              </div>
            )}
          </div>

          {/* Chú giải bản đồ (đặt góc dưới trái để không bao giờ đè nút Trợ lý AI góc dưới phải) */}
          <div className="absolute bottom-3 left-3 z-[400] bg-white p-3 rounded-md shadow-md border border-slate-200 text-xs flex flex-col gap-1.5">
            <span className="font-semibold text-slate-900 text-xs uppercase tracking-wide">
              Chú giải bản đồ
            </span>
            {userLocation && (
              <div className="bg-blue-600/95 text-white px-3 py-1.5 rounded-lg shadow-md text-[11px] font-semibold flex items-center gap-2">
                <span>Quanh bạn (2 km): {nearbyOpenCount} sự cố đang mở</span>
                <button
                  type="button"
                  onClick={() => setUserLocation(null)}
                  className="text-blue-100 hover:text-white underline cursor-pointer"
                >
                  Ẩn
                </button>
              </div>
            )}

            {showHeatmap && (
              <div className="pb-1.5 mb-1 border-b border-slate-100 space-y-1">
                <div className="text-[10px] font-semibold text-slate-600">
                  {heatmapMode === 'RISK'
                    ? 'Nhiệt Rủi ro (Mức độ × Mật độ)'
                    : 'Nhiệt Mật độ (Cụm sự cố gần nhau)'}
                </div>
                <div
                  className="h-2 w-40 rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, #38bdf8 0%, #22c55e 35%, #facc15 65%, #f97316 85%, #e11d48 100%)',
                  }}
                />
                <div className="flex justify-between text-[9px] text-slate-500 font-medium">
                  <span>{heatmapMode === 'RISK' ? 'Nhẹ' : 'Thưa (1 điểm)'}</span>
                  <span>Trung bình</span>
                  <span>{heatmapMode === 'RISK' ? 'Khẩn cấp' : 'Điểm nóng (≥3)'}</span>
                </div>
              </div>
            )}
            <div className="flex items-center gap-2 text-slate-700">
              <span className="w-3 h-3 rounded-full bg-rose-600 border border-white shadow-xs"></span>
              <span>Ổ gà, sụt lún</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <span className="w-3 h-3 rounded-full bg-amber-600 border border-white shadow-xs"></span>
              <span>Vết nứt mặt đường</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <span className="w-3 h-3 rounded-full bg-blue-600 border border-white shadow-xs"></span>
              <span>Điểm ngập úng</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <span className="w-3 h-3 rounded-full bg-slate-600 border border-white shadow-xs"></span>
              <span>Vật cản / Khác</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <span className="w-3 h-3 rounded-full bg-emerald-600 border border-white shadow-xs"></span>
              <span>Đã sửa xong</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
