import React, { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { Incident } from '../../types';

export type HeatmapMode = 'RISK' | 'DENSITY';

interface HeatmapLayerProps {
  incidents: Incident[];
  visible: boolean;
  mode?: HeatmapMode;
}

// Tạo bảng màu 256 mức chuẩn GIS (Xanh dương -> Lục -> Vàng -> Cam -> Đỏ)
const createGradientLut = (): Uint8ClampedArray => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(256 * 4);

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(37, 99, 235, 0)');
  grad.addColorStop(0.25, 'rgba(56, 189, 248, 0.55)');
  grad.addColorStop(0.5, 'rgba(34, 197, 94, 0.72)');
  grad.addColorStop(0.72, 'rgba(250, 204, 21, 0.85)');
  grad.addColorStop(0.88, 'rgba(249, 115, 22, 0.92)');
  grad.addColorStop(1.0, 'rgba(225, 29, 72, 0.96)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
};

const getIncidentHeatWeight = (inc: Incident, mode: HeatmapMode): number => {
  // Chỉ tính các sự cố đang mở (bỏ qua sự cố đã hoàn thành/đóng/từ chối)
  if (inc.status === 'RESOLVED' || inc.status === 'CLOSED' || inc.status === 'REJECTED') {
    return 0;
  }

  // Chế độ Mật độ thuần (DENSITY): mỗi điểm đơn lẻ chỉ ~0.38 (xanh/lục nhẹ),
  // chỉ khi từ 2-3 sự cố trở lên tụ cụm gần nhau mới cộng dồn lên vàng -> cam -> đỏ rực.
  if (mode === 'DENSITY') {
    return 0.38;
  }

  // Chế độ Rủi ro có trọng số (RISK): ưu tiên mức độ nghiêm trọng & phản ánh cộng đồng
  let base = 0.55;
  if (inc.severity === 'CRITICAL') base = 1.0;
  else if (inc.severity === 'HIGH') base = 0.8;
  else if (inc.severity === 'MEDIUM') base = 0.55;
  else if (inc.severity === 'LOW') base = 0.35;

  if (inc.upvoteCount && inc.upvoteCount >= 5) base = Math.min(1.0, base + 0.2);
  else if (inc.upvoteCount && inc.upvoteCount >= 3) base = Math.min(1.0, base + 0.1);
  return base;
};

export const HeatmapLayer: React.FC<HeatmapLayerProps> = ({
  incidents,
  visible,
  mode = 'RISK',
}) => {
  const map = useMap();

  useEffect(() => {
    if (!visible) return;

    const container = map.getContainer();
    const canvas = L.DomUtil.create('canvas', 'roadvision-heatmap-canvas') as HTMLCanvasElement;
    canvas.style.position = 'absolute';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '350';
    container.appendChild(canvas);

    const offscreen = document.createElement('canvas');
    const lut = createGradientLut();

    const draw = () => {
      const size = map.getSize();
      if (size.x <= 0 || size.y <= 0) return;

      canvas.width = size.x;
      canvas.height = size.y;
      offscreen.width = size.x;
      offscreen.height = size.y;

      const octx = offscreen.getContext('2d');
      const ctx = canvas.getContext('2d');
      if (!octx || !ctx) return;

      octx.clearRect(0, 0, size.x, size.y);
      ctx.clearRect(0, 0, size.x, size.y);

      const zoom = map.getZoom();
      // Bán kính điểm nóng co giãn hợp lý theo mức zoom
      const radius = Math.max(22, Math.min(54, 16 + (zoom - 5) * 3.5));

      for (const inc of incidents) {
        if (typeof inc.latitude !== 'number' || typeof inc.longitude !== 'number') continue;
        if (Number.isNaN(inc.latitude) || Number.isNaN(inc.longitude)) continue;

        const pt = map.latLngToContainerPoint([inc.latitude, inc.longitude]);
        if (pt.x < -radius || pt.y < -radius || pt.x > size.x + radius || pt.y > size.y + radius) {
          continue;
        }

        const weight = getIncidentHeatWeight(inc, mode);
        if (weight <= 0) continue;
        const radial = octx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, radius);
        radial.addColorStop(0, `rgba(0, 0, 0, ${weight})`);
        radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
        octx.fillStyle = radial;
        octx.beginPath();
        octx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        octx.fill();
      }

      const imgData = octx.getImageData(0, 0, size.x, size.y);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha === 0) continue;
        const idx = alpha * 4;
        data[i] = lut[idx];
        data[i + 1] = lut[idx + 1];
        data[i + 2] = lut[idx + 2];
        data[i + 3] = Math.min(220, lut[idx + 3]);
      }

      ctx.putImageData(imgData, 0, 0);
    };

    draw();
    map.on('move zoom viewreset resize', draw);

    return () => {
      map.off('move zoom viewreset resize', draw);
      if (canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
    };
  }, [map, incidents, visible, mode]);

  return null;
};
