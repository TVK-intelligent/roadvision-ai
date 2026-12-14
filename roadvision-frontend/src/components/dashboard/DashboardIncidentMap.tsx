import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Incident } from '../../types';
import { StatusBadge } from '../StatusBadge';
import { SEVERITY_META } from './dashboardUtils';
import {
  MapAutoResize,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  VIETNAM_CENTER,
  VIETNAM_MAX_BOUNDS,
} from '../map/mapHelpers';
import {
  DEFAULT_AREA_TARGET,
  MapAreaFlyToController,
  MapAreaSearchBox,
  MapAreaTarget,
  VietnamMaskLayer,
} from '../map/VietnamFocusOverlay';
import { MapPin, ChevronRight } from 'lucide-react';

interface DashboardIncidentMapProps {
  title: string;
  subtitle?: string;
  incidents: Incident[];
  emptyText?: string;
  headerAction?: React.ReactNode;
  heightClassName?: string;
  focusVietnam?: boolean;
}

const FitBoundsHelper: React.FC<{ points: Array<[number, number]>; focusVietnam?: boolean }> = ({
  points,
  focusVietnam,
}) => {
  const map = useMap();

  useEffect(() => {
    if (focusVietnam) return;
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    const bounds = L.latLngBounds(points);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 });
    }
  }, [map, points, focusVietnam]);

  return null;
};

export const DashboardIncidentMap: React.FC<DashboardIncidentMapProps> = ({
  title,
  subtitle,
  incidents,
  emptyText = 'Chưa có điểm nào có vị trí trên bản đồ.',
  headerAction,
  heightClassName = 'h-72',
  focusVietnam = false,
}) => {
  const validIncidents = useMemo(
    () =>
      incidents.filter(
        (i) =>
          typeof i.latitude === 'number' &&
          typeof i.longitude === 'number' &&
          !Number.isNaN(i.latitude) &&
          !Number.isNaN(i.longitude)
      ),
    [incidents]
  );

  const points = useMemo<Array<[number, number]>>(
    () => validIncidents.map((i) => [i.latitude!, i.longitude!]),
    [validIncidents]
  );

  const [areaTarget, setAreaTarget] = useState<MapAreaTarget>(DEFAULT_AREA_TARGET);
  const [areaTrigger, setAreaTrigger] = useState<number>(0);

  const defaultCenter: [number, number] = focusVietnam
    ? [21.0055, 105.8125]
    : points[0] || VIETNAM_CENTER;

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-3.5 h-full">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {headerAction}
      </div>

      {/* Chú giải màu ngắn gọn */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
        {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((sev) => {
          const meta = SEVERITY_META[sev];
          return (
            <span key={sev} className="inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
              <span>{meta.label}</span>
            </span>
          );
        })}
        <span className="ml-auto text-slate-400 font-medium">{validIncidents.length} điểm</span>
      </div>

      {validIncidents.length === 0 ? (
        <div className={`${heightClassName} rounded-lg bg-slate-50 border border-dashed border-slate-200 flex flex-col items-center justify-center text-center p-4 gap-2`}>
          <MapPin className="w-6 h-6 text-slate-400" />
          <p className="text-xs text-slate-500 max-w-xs">{emptyText}</p>
        </div>
      ) : (
        <div className={`${heightClassName} w-full rounded-lg overflow-hidden border border-slate-200 relative z-0 isolate`}>
          <MapContainer
            center={defaultCenter}
            zoom={focusVietnam ? 13.5 : 12}
            minZoom={5}
            zoomSnap={0.25}
            maxBounds={VIETNAM_MAX_BOUNDS}
            maxBoundsViscosity={0.7}
            style={{ width: '100%', height: '100%' }}
            scrollWheelZoom={true}
          >
            <MapAutoResize />
            <TileLayer
              attribution={OSM_ATTRIBUTION}
              url={OSM_TILE_URL}
              maxZoom={19}
            />
            <FitBoundsHelper points={points} focusVietnam={focusVietnam} />
            {focusVietnam && (
              <>
                {areaTarget.id === 'ALL' && <VietnamMaskLayer />}
                <MapAreaFlyToController target={areaTarget} trigger={areaTrigger} />
              </>
            )}
            {validIncidents.map((item) => {
              const sev = SEVERITY_META[item.severity || 'MEDIUM'] || SEVERITY_META.MEDIUM;
              const isDone = item.status === 'RESOLVED' || item.status === 'CLOSED';
              const markerColor = isDone ? '#10b981' : sev.color;

              return (
                <CircleMarker
                  key={item.id}
                  center={[item.latitude!, item.longitude!]}
                  radius={7}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 2,
                    fillColor: markerColor,
                    fillOpacity: 0.9,
                  }}
                >
                  <Popup minWidth={210}>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-blue-700">{item.ticketCode}</span>
                        <StatusBadge status={item.status} />
                      </div>
                      <div className="font-semibold text-slate-900 line-clamp-2">{item.title}</div>
                      {item.address && (
                        <div className="text-[11px] text-slate-500 line-clamp-2">{item.address}</div>
                      )}
                      <div className="pt-1">
                        <Link
                          to={`/incidents/${item.id}`}
                          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-semibold"
                        >
                          <span>Xem chi tiết</span>
                          <ChevronRight className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>
          {focusVietnam && (
            <div className="absolute top-2.5 right-2.5 z-[400]">
              <MapAreaSearchBox
                compact
                selectedTarget={areaTarget}
                onSelect={(next) => {
                  setAreaTarget(next);
                  setAreaTrigger((n) => n + 1);
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
