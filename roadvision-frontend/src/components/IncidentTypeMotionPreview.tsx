import React, { useEffect, useState } from 'react';

interface IncidentTypeMotionPreviewProps {
  type: 'POTHOLE' | 'ROAD_CRACK' | 'ROAD_FLOODING' | 'ROAD_OBSTACLE';
  active: boolean;
}

const PREVIEW_META: Record<
  IncidentTypeMotionPreviewProps['type'],
  {
    imageUrl: string;
    code: string;
    targetPct: number;
    laserColor: string;
    laserGlow: string;
    boxBorder: string;
    cornerColor: string;
    badgeBg: string;
    ambientColor: string;
    boxPos: { top: string; left: string; width: string; height: string };
  }
> = {
  POTHOLE: {
    imageUrl: '/images/ui/pothole-ai.jpg',
    code: 'POTH',
    targetPct: 96,
    laserColor: 'bg-rose-400',
    laserGlow: 'shadow-[0_0_12px_3px_rgba(244,63,94,0.9)]',
    boxBorder: 'border-rose-400/90',
    cornerColor: 'border-rose-400',
    badgeBg: 'bg-rose-600/90 border-rose-300/60',
    ambientColor: 'border-rose-400',
    boxPos: { top: '24%', left: '22%', width: '56%', height: '54%' },
  },
  ROAD_CRACK: {
    imageUrl: '/images/ui/crack-ai.jpg',
    code: 'CRK',
    targetPct: 93,
    laserColor: 'bg-amber-300',
    laserGlow: 'shadow-[0_0_12px_3px_rgba(245,158,11,0.9)]',
    boxBorder: 'border-amber-400/90',
    cornerColor: 'border-amber-300',
    badgeBg: 'bg-amber-600/90 border-amber-300/60',
    ambientColor: 'border-amber-300',
    boxPos: { top: '22%', left: '20%', width: '60%', height: '56%' },
  },
  ROAD_FLOODING: {
    imageUrl: '/images/ui/flood-ai.jpg',
    code: 'FLD',
    targetPct: 94,
    laserColor: 'bg-cyan-300',
    laserGlow: 'shadow-[0_0_12px_3px_rgba(34,211,238,0.9)]',
    boxBorder: 'border-cyan-300/90',
    cornerColor: 'border-cyan-300',
    badgeBg: 'bg-sky-600/90 border-cyan-200/60',
    ambientColor: 'border-cyan-300',
    boxPos: { top: '24%', left: '18%', width: '64%', height: '54%' },
  },
  ROAD_OBSTACLE: {
    imageUrl: '/images/ui/obstacle-ai.jpg',
    code: 'OBS',
    targetPct: 92,
    laserColor: 'bg-slate-100',
    laserGlow: 'shadow-[0_0_12px_3px_rgba(226,232,240,0.9)]',
    boxBorder: 'border-slate-200/90',
    cornerColor: 'border-orange-400',
    badgeBg: 'bg-slate-800/90 border-slate-300/50',
    ambientColor: 'border-orange-400',
    boxPos: { top: '18%', left: '20%', width: '60%', height: '64%' },
  },
};

export const IncidentTypeMotionPreview: React.FC<IncidentTypeMotionPreviewProps> = ({
  type,
  active,
}) => {
  const meta = PREVIEW_META[type];
  const [displayPct, setDisplayPct] = useState<number>(active ? meta.targetPct : 0);

  // Chỉ số % đếm số động (0% -> targetPct%) khi người dùng cuộn tới
  useEffect(() => {
    if (!active) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplayPct(meta.targetPct);
      return;
    }
    let frameId = 0;
    const duration = 900;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayPct(Math.round(eased * meta.targetPct));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [active, meta.targetPct]);

  return (
    <div className="relative h-32 w-full rounded-lg bg-slate-900 border border-slate-200/90 overflow-hidden select-none">
      {/* Ảnh minh họa 3D đồng bộ chuẩn studio dark-slate */}
      <img
        src={meta.imageUrl}
        alt={meta.code}
        loading="lazy"
        className="w-full h-full object-cover brightness-[0.95] contrast-[1.04] transition-transform duration-700 ease-out group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-slate-950/20 pointer-events-none" />

      {/* Khung AI Bounding Box nét đứt + 4 góc ngắm */}
      <div
        style={meta.boxPos}
        className={`absolute border border-dashed ${meta.boxBorder} rounded-xs pointer-events-none transition-transform duration-300 group-hover:scale-[1.03]`}
      >
        <span className={`absolute -top-[1.5px] -left-[1.5px] w-2.5 h-2.5 border-t-2 border-l-2 ${meta.cornerColor}`} />
        <span className={`absolute -top-[1.5px] -right-[1.5px] w-2.5 h-2.5 border-t-2 border-r-2 ${meta.cornerColor}`} />
        <span className={`absolute -bottom-[1.5px] -left-[1.5px] w-2.5 h-2.5 border-b-2 border-l-2 ${meta.cornerColor}`} />
        <span className={`absolute -bottom-[1.5px] -right-[1.5px] w-2.5 h-2.5 border-b-2 border-r-2 ${meta.cornerColor}`} />

        {/* Bước 4: Ambient Dynamic Loop riêng theo từng loại sự cố */}
        {active && type === 'POTHOLE' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="w-8 h-8 rounded-full border-2 border-rose-400/90 rv-animate-ripple" />
          </div>
        )}

        {active && type === 'ROAD_CRACK' && (
          <svg viewBox="0 0 100 60" className="w-full h-full opacity-85 rv-animate-shimmer">
            <path
              d="M12 46 L34 32 L52 38 L72 20 L88 26"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}

        {active && type === 'ROAD_FLOODING' && (
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <span className="w-10 h-4 rounded-full border border-cyan-300/90 rv-animate-ripple" />
            <svg viewBox="0 0 120 60" className="absolute inset-0 w-full h-full opacity-70">
              <g stroke="#bae6fd" strokeWidth="1.2" strokeLinecap="round">
                <line x1="25" y1="6" x2="22" y2="15" className="rv-animate-rain" />
                <line x1="60" y1="4" x2="57" y2="13" style={{ animationDelay: '0.5s' }} className="rv-animate-rain" />
                <line x1="92" y1="8" x2="89" y2="17" style={{ animationDelay: '1s' }} className="rv-animate-rain" />
              </g>
            </svg>
          </div>
        )}

        {active && type === 'ROAD_OBSTACLE' && (
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-400 shadow-[0_0_8px_2px_rgba(251,146,60,0.95)] rv-animate-beacon" />
          </div>
        )}
      </div>

      {/* Nhãn AI góc trên phải (đếm số % động: POTH 96%, CRK 93%, FLD 94%, OBS 92%) */}
      <div
        className={`absolute top-2 right-2 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold text-white backdrop-blur-xs shadow-sm ${meta.badgeBg}`}
      >
        {meta.code} {displayPct}%
      </div>

      {/* Bước 2: Đường tia laser AI quét dọc phát sáng */}
      {active && (
        <div
          className={`rv-animate-laser-y absolute left-0 right-0 h-[2px] ${meta.laserColor} ${meta.laserGlow} pointer-events-none`}
        />
      )}
    </div>
  );
};
