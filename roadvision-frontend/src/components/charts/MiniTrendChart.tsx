import React from 'react';
import { StreamPoint } from '../../types';

interface MiniTrendChartProps {
  title: string;
  subtitle?: string;
  points: StreamPoint[];
  headerAction?: React.ReactNode;
}

export const MiniTrendChart: React.FC<MiniTrendChartProps> = ({
  title,
  subtitle,
  points,
  headerAction,
}) => {
  const maxVal = Math.max(1, ...points.flatMap((p) => [p.aiSensorCount, p.citizenReportCount]));

  const buildCoords = (key: 'aiSensorCount' | 'citizenReportCount') => {
    if (points.length === 0) return [];
    return points.map((pt, idx) => {
      const x = points.length > 1 ? (idx / (points.length - 1)) * 700 : 350;
      const y = 138 - (pt[key] / maxVal) * 114;
      return { x, y, val: pt[key], label: pt.timeLabel };
    });
  };

  const buildSmoothPath = (coords: Array<{ x: number; y: number }>) => {
    if (coords.length === 0) return 'M0,138 L700,138';
    let d = `M ${coords[0].x},${coords[0].y}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cpX = prev.x + (curr.x - prev.x) / 2;
      d += ` C ${cpX},${prev.y} ${cpX},${curr.y} ${curr.x},${curr.y}`;
    }
    return d;
  };

  const reportedCoords = buildCoords('aiSensorCount');
  const resolvedCoords = buildCoords('citizenReportCount');
  const reportedLine = buildSmoothPath(reportedCoords);
  const resolvedLine = buildSmoothPath(resolvedCoords);

  return (
    <div className="bg-white p-5 md:p-6 rounded-xl border border-slate-200/90 shadow-xs flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-4 text-xs font-semibold">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
            <span className="text-slate-700">Sự cố tiếp nhận</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            <span className="text-slate-600">Đã nghiệm thu</span>
          </div>
          {headerAction}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
          Chưa có chuỗi dữ liệu xu hướng theo thời gian
        </div>
      ) : (
        <div className="bg-slate-50/70 rounded-lg p-3.5 border border-slate-200/80">
          <svg className="w-full h-40 overflow-visible" fill="none" preserveAspectRatio="none" viewBox="0 0 700 150">
            <defs>
              <linearGradient id="homeGradBlue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="homeGradGreen" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
              </linearGradient>
            </defs>

            <line stroke="#cbd5e1" strokeDasharray="4 4" strokeOpacity="0.5" x1="0" x2="700" y1="24" y2="24" />
            <line stroke="#cbd5e1" strokeDasharray="4 4" strokeOpacity="0.5" x1="0" x2="700" y1="62" y2="62" />
            <line stroke="#cbd5e1" strokeDasharray="4 4" strokeOpacity="0.5" x1="0" x2="700" y1="100" y2="100" />
            <line stroke="#cbd5e1" strokeDasharray="4 4" strokeOpacity="0.5" x1="0" x2="700" y1="138" y2="138" />

            <path d={`${reportedLine} L 700,150 L 0,150 Z`} fill="url(#homeGradBlue)" />
            <path d={reportedLine} stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />

            <path d={`${resolvedLine} L 700,150 L 0,150 Z`} fill="url(#homeGradGreen)" />
            <path d={resolvedLine} stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" />

            {reportedCoords.map((pt, i) => (
              <circle key={`r-${i}`} cx={pt.x} cy={pt.y} r="3.2" fill="#2563eb" stroke="#ffffff" strokeWidth="1.5">
                <title>{`${pt.label}: ${pt.val} tiếp nhận`}</title>
              </circle>
            ))}
            {resolvedCoords.map((pt, i) => (
              <circle key={`c-${i}`} cx={pt.x} cy={pt.y} r="3" fill="#10b981" stroke="#ffffff" strokeWidth="1.5">
                <title>{`${pt.label}: ${pt.val} nghiệm thu`}</title>
              </circle>
            ))}
          </svg>

          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono mt-2 px-1">
            {points.map((pt, i) => (
              <span key={i} className="truncate">{pt.timeLabel}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
