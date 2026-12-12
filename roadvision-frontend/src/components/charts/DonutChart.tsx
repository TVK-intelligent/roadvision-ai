import React, { useState } from 'react';
import { Link } from 'react-router-dom';

export interface DonutSegment {
  id: string;
  label: string;
  value: number;
  color: string;
  dotClass: string;
  to?: string;
}

interface DonutChartProps {
  title: string;
  subtitle?: string;
  centerLabel: string;
  centerValue: number | string;
  segments: DonutSegment[];
  headerAction?: React.ReactNode;
  emptyText?: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  title,
  subtitle,
  centerLabel,
  centerValue,
  segments,
  headerAction,
  emptyText = 'Chưa có dữ liệu thống kê',
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const activeSegments = segments.filter((s) => s.value > 0);
  const hoveredSegment = segments.find((s) => s.id === hoveredId);

  return (
    <div className="bg-white p-5 md:p-6 rounded-xl border border-slate-200/90 shadow-xs flex flex-col justify-between gap-4 h-full overflow-hidden">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {total === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
          {emptyText}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0">
          {/* SVG Ring */}
          <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
              <circle
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth={strokeWidth}
              />
              {activeSegments.map((seg) => {
                const segLen = (seg.value / total) * circumference;
                const dashArray = `${Math.max(segLen - 1.5, 1)} ${circumference}`;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += segLen;
                const isHovered = hoveredId === seg.id;

                return (
                  <circle
                    key={seg.id}
                    cx="75"
                    cy="75"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                    className="transition-all duration-200 cursor-pointer"
                    opacity={hoveredId && !isHovered ? 0.45 : 1}
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  />
                );
              })}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              <span className="text-xl font-extrabold text-slate-900 font-mono leading-none">
                {hoveredSegment ? hoveredSegment.value : centerValue}
              </span>
              <span className="text-[10px] font-medium text-slate-500 mt-1 line-clamp-1">
                {hoveredSegment ? hoveredSegment.label : centerLabel}
              </span>
            </div>
          </div>

          {/* Legend */}
          <div className="flex-1 w-full min-w-0 space-y-1.5">
            {segments.map((seg) => {
              const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
              const content = (
                <div
                  onMouseEnter={() => setHoveredId(seg.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-lg text-xs transition-colors ${
                    hoveredId === seg.id ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                    <span className="text-slate-700 font-medium whitespace-nowrap">{seg.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-mono">
                    <span className="font-bold text-slate-900">{seg.value}</span>
                    <span className="text-[11px] text-slate-400 w-8 text-right">{pct}%</span>
                  </div>
                </div>
              );

              return seg.to ? (
                <Link key={seg.id} to={seg.to} className="block">
                  {content}
                </Link>
              ) : (
                <div key={seg.id}>{content}</div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
