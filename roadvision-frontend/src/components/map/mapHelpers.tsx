import React, { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

export const OSM_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=vi';
export const OSM_ATTRIBUTION = '&copy; Google Maps / RoadVision';

export const VIETNAM_CENTER: [number, number] = [16.0544, 108.2022];
export const VIETNAM_BOUNDS: [[number, number], [number, number]] = [
  [8.18, 102.14],
  [23.39, 114.5],
];
export const VIETNAM_MAX_BOUNDS: [[number, number], [number, number]] = [
  [6.5, 100.5],
  [24.5, 116.5],
];

/**
 * Tự động cập nhật kích thước khung bản đồ Leaflet khi container thay đổi kích thước (thu gọn Sidebar, mở modal...).
 */
export const MapAutoResize: React.FC = () => {
  const map = useMap();

  useEffect(() => {
    const refresh = () => {
      map.invalidateSize({ animate: false });
    };

    refresh();
    const timer1 = setTimeout(refresh, 150);
    const timer2 = setTimeout(refresh, 450);

    const container = map.getContainer();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(() => {
        refresh();
      });
      observer.observe(container);
    }

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      observer?.disconnect();
    };
  }, [map]);

  return null;
};

/**
 * Tạo icon ghim SVG nội tuyến (không phụ thuộc CDN ngoài).
 */
export function createPinDivIcon(color: string, size: 'md' | 'lg' = 'lg'): L.DivIcon {
  const w = size === 'lg' ? 28 : 22;
  const h = size === 'lg' ? 38 : 30;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 28 38" fill="none">
      <path d="M14 1.5C7.1 1.5 1.5 7.1 1.5 14C1.5 23.2 14 36.2 14 36.2C14 36.2 26.5 23.2 26.5 14C26.5 7.1 20.9 1.5 14 1.5Z" fill="${color}" stroke="#ffffff" stroke-width="2.2"/>
      <circle cx="14" cy="14" r="4.8" fill="#ffffff"/>
    </svg>
  `;
  return L.divIcon({
    html: svg,
    className: 'custom-svg-pin-marker',
    iconSize: [w, h],
    iconAnchor: [w / 2, h - 2],
    popupAnchor: [0, -(h - 6)],
  });
}

export const DEFAULT_INCIDENT_PIN = createPinDivIcon('#2563eb', 'lg');
export const DEFAULT_DEPOT_PIN = createPinDivIcon('#16a34a', 'lg');
