import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Incident } from '../types';
import { StatusBadge } from './StatusBadge';
import { buildGoogleMapsDirectionsUrl } from '../utils/roleHelpers';
import { MapAutoResize, OSM_ATTRIBUTION, OSM_TILE_URL } from './map/mapHelpers';
import { Eye, MapPin, Navigation, Route } from 'lucide-react';

const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const getPriorityRank = (task: Incident): number => {
  const isOverdue = Boolean(
    task.flag === 'SLA_OVERDUE' ||
      (task.plannedDeadline &&
        Date.now() > new Date(task.plannedDeadline).getTime() &&
        !['RESOLVED', 'CLOSED', 'REJECTED'].includes(task.status))
  );
  if (task.severity === 'CRITICAL' || isOverdue || task.status === 'REWORK_REQUIRED') return 0;
  if (task.severity === 'HIGH') return 1;
  if (task.severity === 'MEDIUM') return 2;
  return 3;
};

const optimizeTaskRoute = (tasks: Incident[]) => {
  if (tasks.length <= 1) {
    return { orderedTasks: tasks, totalDistanceKm: 0, legDistancesKm: tasks.map(() => 0) };
  }
  const remaining = [...tasks];
  // Bắt đầu từ điểm ưu tiên cao nhất (CRITICAL / Quá hạn SLA trước)
  remaining.sort((a, b) => getPriorityRank(a) - getPriorityRank(b));
  const ordered: Incident[] = [remaining.shift()!];
  const legs: number[] = [0];
  let total = 0;

  while (remaining.length > 0) {
    const current = ordered[ordered.length - 1];
    const curLat = Number(current.latitude);
    const curLng = Number(current.longitude);
    let bestIdx = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    let bestDist = 0;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const dist = haversineKm(curLat, curLng, Number(cand.latitude), Number(cand.longitude));
      // Ưu tiên điểm CRITICAL/quá hạn với hệ số khoảng cách nhỏ hơn để đi trước nếu không quá xa
      const weight = getPriorityRank(cand) === 0 ? 0.5 : 1.0;
      const score = dist * weight;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
        bestDist = dist;
      }
    }

    ordered.push(remaining.splice(bestIdx, 1)[0]);
    legs.push(bestDist);
    total += bestDist;
  }

  return { orderedTasks: ordered, totalDistanceKm: total, legDistancesKm: legs };
};

interface TaskMapViewProps {
  tasks: Incident[];
  mode: 'INSPECTION' | 'CONSTRUCTION';
}

const createTaskMarkerIcon = (task: Incident, mode: 'INSPECTION' | 'CONSTRUCTION', orderNumber?: number) => {
  let bg = mode === 'INSPECTION' ? '#0d9488' : '#d97706';

  const isOverdue = Boolean(
    task.plannedDeadline &&
      Date.now() > new Date(task.plannedDeadline).getTime() &&
      ['ASSIGNED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(task.status)
  );

  if (['RESOLVED', 'CLOSED'].includes(task.status)) {
    bg = '#16a34a';
  } else if (task.status === 'REWORK_REQUIRED' || isOverdue || task.severity === 'CRITICAL') {
    bg = '#e11d48';
  } else if (task.status === 'INSPECTING' || task.status === 'IN_PROGRESS') {
    bg = '#2563eb';
  }

  const size = orderNumber ? 26 : 20;
  const inner = orderNumber
    ? `<div style="width:26px;height:26px;border-radius:50%;background:${bg};border:2.5px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.4);color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;">${orderNumber}</div>`
    : `<div style="width:20px;height:20px;border-radius:50%;background:${bg};border:2.5px solid #fff;box-shadow:0 2px 5px rgba(15,23,42,0.35);"></div>`;

  return L.divIcon({
    html: `<div style="display:flex;align-items:center;justify-content:center;">${inner}</div>`,
    className: 'custom-task-map-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2)],
  });
};

const MapViewportController: React.FC<{
  tasks: Incident[];
  focusCenter: [number, number] | null;
}> = ({ tasks, focusCenter }) => {
  const map = useMap();

  useEffect(() => {
    if (focusCenter) {
      map.flyTo(focusCenter, 15, { duration: 0.8 });
      return;
    }
    const valid = tasks.filter(
      (t) => !isNaN(Number(t.latitude)) && !isNaN(Number(t.longitude)) && Number(t.latitude) !== 0
    );
    if (valid.length === 1) {
      map.setView([Number(valid[0].latitude), Number(valid[0].longitude)], 14);
    } else if (valid.length > 1) {
      const bounds = L.latLngBounds(
        valid.map((t) => [Number(t.latitude), Number(t.longitude)] as [number, number])
      );
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }, [tasks, focusCenter, map]);

  return null;
};

export const TaskMapView: React.FC<TaskMapViewProps> = ({ tasks, mode }) => {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [focusCenter, setFocusCenter] = useState<[number, number] | null>(null);
  const [routeOptimized, setRouteOptimized] = useState<boolean>(false);

  const validTasks = useMemo(
    () =>
      tasks.filter(
        (t) => !isNaN(Number(t.latitude)) && !isNaN(Number(t.longitude)) && Number(t.latitude) !== 0
      ),
    [tasks]
  );

  const routePlan = useMemo(() => optimizeTaskRoute(validTasks), [validTasks]);
  const displayedTasks = routeOptimized ? routePlan.orderedTasks : validTasks;
  const polylinePositions = useMemo(
    () =>
      routeOptimized
        ? routePlan.orderedTasks.map((t) => [Number(t.latitude), Number(t.longitude)] as [number, number])
        : [],
    [routeOptimized, routePlan.orderedTasks]
  );

  const initialCenter: [number, number] =
    validTasks.length > 0
      ? [Number(validTasks[0].latitude), Number(validTasks[0].longitude)]
      : [21.0285, 105.8542];

  const handleSelectTask = (task: Incident) => {
    setSelectedId(task.id);
    if (!isNaN(Number(task.latitude)) && !isNaN(Number(task.longitude))) {
      setFocusCenter([Number(task.latitude), Number(task.longitude)]);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-white rounded-xl border border-slate-200/90 shadow-xs p-3 h-[560px]">
      {/* Cột trái: Danh sách nhiệm vụ gọn */}
      <div className="lg:col-span-4 flex flex-col border border-slate-200 rounded-lg overflow-hidden bg-slate-50/40">
        <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
          <span>Danh sách điểm ({displayedTasks.length})</span>
          {validTasks.length >= 2 ? (
            <button
              type="button"
              onClick={() => setRouteOptimized((prev) => !prev)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                routeOptimized
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200'
              }`}
              title="Sắp xếp thứ tự di chuyển tối ưu (ưu tiên điểm khẩn cấp & gần nhất)"
            >
              <Route className="w-3 h-3" />
              <span>{routeOptimized ? 'Đang tối ưu lộ trình' : 'Tối ưu lộ trình'}</span>
            </button>
          ) : (
            <span className="text-[11px] font-normal text-slate-500">Chạm để xem trên bản đồ</span>
          )}
        </div>

        {routeOptimized && validTasks.length >= 2 && (
          <div className="px-3.5 py-2 bg-blue-50/90 border-b border-blue-100 text-[11px] text-blue-900 flex items-center justify-between">
            <span className="font-semibold">Lộ trình gợi ý ({displayedTasks.length} điểm)</span>
            <span className="font-mono font-bold">~{routePlan.totalDistanceKm.toFixed(1)} km</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80">
          {displayedTasks.map((task, idx) => {
            const isSelected = selectedId === task.id;
            const mapsUrl = buildGoogleMapsDirectionsUrl(task.latitude, task.longitude);
            const legKm = routeOptimized ? routePlan.legDistancesKm[idx] : 0;

            return (
              <div
                key={task.id}
                onClick={() => handleSelectTask(task)}
                className={`p-3 cursor-pointer transition-colors space-y-1.5 ${
                  isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {routeOptimized && (
                      <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                    )}
                    <span className="font-mono text-xs font-bold text-blue-700">{task.ticketCode}</span>
                    {routeOptimized && idx > 0 && (
                      <span className="text-[10px] font-mono text-slate-500">+{legKm.toFixed(1)} km</span>
                    )}
                  </div>
                  <StatusBadge status={task.status} />
                </div>
                <p className="text-xs font-semibold text-slate-900 line-clamp-1">{task.title}</p>
                <p className="text-[11px] text-slate-500 flex items-center gap-1 line-clamp-1">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">
                    {task.address || `${Number(task.latitude).toFixed(4)}, ${Number(task.longitude).toFixed(4)}`}
                  </span>
                </p>
                <div className="flex items-center justify-between pt-1">
                  <Link
                    to={`/incidents/${task.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="text-[11px] font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Chi tiết</span>
                  </Link>
                  {mapsUrl && (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-[11px] font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>Chỉ đường</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cột phải: Bản đồ Leaflet */}
      <div className="lg:col-span-8 rounded-lg overflow-hidden border border-slate-200 relative z-0 isolate min-h-[300px]">
        <MapContainer center={initialCenter} zoom={13} className="w-full h-full">
          <MapAutoResize />
          <TileLayer
            attribution={OSM_ATTRIBUTION}
            url={OSM_TILE_URL}
            maxZoom={19}
          />
          <MapViewportController tasks={displayedTasks} focusCenter={focusCenter} />
          {routeOptimized && polylinePositions.length >= 2 && (
            <Polyline
              positions={polylinePositions}
              pathOptions={{ color: '#2563eb', weight: 4, opacity: 0.8, dashArray: '8 6' }}
            />
          )}
          {displayedTasks.map((task, idx) => {
            const mapsUrl = buildGoogleMapsDirectionsUrl(task.latitude, task.longitude);
            return (
              <Marker
                key={task.id}
                position={[Number(task.latitude), Number(task.longitude)]}
                icon={createTaskMarkerIcon(task, mode, routeOptimized ? idx + 1 : undefined)}
              >
                <Popup>
                  <div className="min-w-[200px] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-blue-700">{task.ticketCode}</span>
                      <StatusBadge status={task.status} />
                    </div>
                    <div className="font-semibold text-slate-900">{task.title}</div>
                    {task.address && <div className="text-[11px] text-slate-600">{task.address}</div>}
                    <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100">
                      <Link
                        to={`/incidents/${task.id}`}
                        className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 !text-white !no-underline font-semibold text-[11px] transition-colors"
                      >
                        Xem chi tiết
                      </Link>
                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 !text-slate-800 !no-underline font-semibold text-[11px] transition-colors"
                        >
                          Chỉ đường
                        </a>
                      )}
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
};
