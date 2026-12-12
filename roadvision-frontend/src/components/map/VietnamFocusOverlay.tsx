import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GeoJSON, useMap } from 'react-leaflet';
import type { Feature, Polygon } from 'geojson';
import { Globe2, Loader2, MapPin, Search, X } from 'lucide-react';
import { NATIONAL_34_PROVINCES } from '../../data/national34Provinces';
import { forwardGeocodeAddress } from '../../utils/geoAddress';

export interface MapAreaTarget {
  id: string;
  label: string;
  center?: [number, number];
  zoom?: number;
  bounds?: [[number, number], [number, number]];
}

export const ALL_VIETNAM_TARGET: MapAreaTarget = {
  id: 'ALL',
  label: 'Toàn quốc (Việt Nam)',
  bounds: [
    [8.6, 103.0],
    [22.7, 109.6],
  ],
};

export const DEFAULT_AREA_TARGET: MapAreaTarget = {
  id: 'HANOI',
  label: 'TP. Hà Nội',
  center: [21.0055, 105.8125],
  zoom: 13.5,
};

function normalizeVi(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

const VIETNAM_MAINLAND_HOLE: [number, number][] = [
  [108.05, 21.55],
  [107.60, 21.30],
  [106.90, 20.80],
  [106.58, 20.25],
  [105.95, 19.78],
  [105.75, 18.80],
  [106.45, 18.00],
  [106.65, 17.45],
  [107.30, 16.85],
  [107.85, 16.35],
  [108.35, 16.05],
  [108.95, 15.15],
  [109.28, 13.78],
  [109.45, 12.88],
  [109.25, 12.20],
  [109.05, 11.45],
  [108.15, 10.85],
  [107.10, 10.32],
  [106.75, 10.10],
  [106.55, 9.65],
  [106.05, 9.25],
  [104.80, 8.55],
  [104.75, 9.15],
  [105.05, 10.00],
  [104.45, 10.38],
  [105.12, 10.92],
  [105.85, 10.95],
  [106.10, 11.65],
  [106.95, 12.25],
  [107.55, 13.10],
  [107.55, 14.65],
  [107.35, 15.85],
  [106.55, 16.65],
  [105.75, 17.75],
  [104.25, 19.25],
  [104.60, 20.25],
  [103.55, 20.85],
  [102.18, 22.40],
  [102.95, 22.75],
  [104.10, 22.85],
  [105.35, 23.38],
  [106.65, 22.90],
  [107.15, 21.85],
  [108.05, 21.55],
];

const VIETNAM_MASK_GEOJSON: Feature<Polygon> = {
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-180, -90],
        [180, -90],
        [180, 90],
        [-180, 90],
        [-180, -90],
      ],
      VIETNAM_MAINLAND_HOLE,
    ],
  },
};

export const VietnamMaskLayer: React.FC = () => {
  return (
    <GeoJSON
      data={VIETNAM_MASK_GEOJSON}
      interactive={false}
      style={{
        fillColor: '#475569',
        fillOpacity: 0.24,
        color: '#2563eb',
        weight: 1.6,
        opacity: 0.7,
        dashArray: '4 3',
      }}
    />
  );
};

export const MapAreaFlyToController: React.FC<{
  target: MapAreaTarget;
  trigger: number;
}> = ({ target, trigger }) => {
  const map = useMap();

  useEffect(() => {
    if (target.center && target.zoom) {
      if (trigger === 0) {
        map.setView(target.center, target.zoom, { animate: false });
      } else {
        map.flyTo(target.center, target.zoom, { duration: 0.9 });
      }
      return;
    }
    if (target.bounds) {
      if (trigger === 0) {
        map.fitBounds(target.bounds, { padding: [8, 8], animate: false });
      } else {
        map.flyToBounds(target.bounds, { padding: [10, 10], duration: 0.9 });
      }
    }
  }, [target, trigger, map]);

  return null;
};

/**
 * Ô tìm kiếm khu vực thông minh trên bản đồ:
 * - Gợi ý tức thì 34 Tỉnh/Thành phố + Toàn quốc (hỗ trợ gõ không dấu)
 * - Gõ tên đường, quận, huyện, địa danh rồi Enter để định vị & bay tới ngay
 */
export const MapAreaSearchBox: React.FC<{
  selectedTarget: MapAreaTarget;
  onSelect: (target: MapAreaTarget) => void;
  compact?: boolean;
}> = ({ selectedTarget, onSelect, compact = false }) => {
  const [query, setQuery] = useState<string>('');
  const [open, setOpen] = useState<boolean>(false);
  const [searchingGeo, setSearchingGeo] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const matchedProvinces = useMemo(() => {
    const q = normalizeVi(query);
    if (!q) return NATIONAL_34_PROVINCES;
    return NATIONAL_34_PROVINCES.filter((p) => {
      const hay = normalizeVi(`${p.name} ${p.shortName} ${p.mergedFrom || ''} ${p.regionLabel}`);
      return hay.includes(q);
    });
  }, [query]);

  const handleGeocodeSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;

    // Nếu khớp chính xác 1 tỉnh/thành thì chọn ngay không cần gọi API ngoài
    if (matchedProvinces.length === 1) {
      const p = matchedProvinces[0];
      onSelect({
        id: p.id,
        label: p.shortName,
        center: p.center,
        zoom: p.isDirectCity ? 13.5 : 12.5,
      });
      setQuery(p.shortName);
      setOpen(false);
      setGeoError(null);
      return;
    }

    setSearchingGeo(true);
    setGeoError(null);
    try {
      const result = await forwardGeocodeAddress(trimmed);
      if (result) {
        onSelect({
          id: `CUSTOM_${Date.now()}`,
          label: trimmed,
          center: [result.lat, result.lng],
          zoom: 14.5,
        });
        setOpen(false);
      } else {
        setGeoError('Không tìm thấy địa điểm này tại Việt Nam');
      }
    } catch {
      setGeoError('Chưa thể tìm kiếm địa điểm lúc này');
    } finally {
      setSearchingGeo(false);
    }
  };

  return (
    <div
      ref={wrapperRef}
      className={`relative ${compact ? 'w-52 sm:w-60' : 'w-60 sm:w-72'}`}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="flex items-center bg-white/95 backdrop-blur-xs rounded-lg shadow-md border border-slate-200 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all">
        <Search className="w-3.5 h-3.5 text-slate-400 ml-2.5 shrink-0" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setGeoError(null);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleGeocodeSearch();
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={`Tìm khu vực (${selectedTarget.label})...`}
          className={`w-full bg-transparent outline-none text-slate-800 placeholder:text-slate-400 ${
            compact ? 'px-2 py-1.5 text-[11px]' : 'px-2 py-2 text-xs'
          }`}
        />
        {searchingGeo ? (
          <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin mr-2.5 shrink-0" />
        ) : query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setGeoError(null);
            }}
            aria-label="Xóa từ khóa"
            className="p-1 mr-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>

      {open && (
        <div className="absolute right-0 mt-1.5 w-full bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden z-[500]">
          {geoError && (
            <div className="px-3 py-2 text-[11px] text-rose-600 bg-rose-50 border-b border-rose-100">
              {geoError}
            </div>
          )}

          {/* Tìm địa chỉ / tên đường cụ thể */}
          {query.trim().length >= 2 && (
            <button
              type="button"
              onClick={handleGeocodeSearch}
              disabled={searchingGeo}
              className="w-full px-3 py-2 text-left text-xs bg-blue-50/70 hover:bg-blue-50 text-blue-700 font-semibold border-b border-blue-100 flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Tìm vị trí &ldquo;{query.trim()}&rdquo; trên bản đồ</span>
            </button>
          )}

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {/* Mục Toàn quốc */}
            <button
              type="button"
              onClick={() => {
                onSelect(ALL_VIETNAM_TARGET);
                setQuery('');
                setOpen(false);
              }}
              className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 cursor-pointer ${
                selectedTarget.id === 'ALL' ? 'bg-blue-50/70 text-blue-700 font-semibold' : 'text-slate-700'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Globe2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Toàn quốc (Việt Nam)</span>
              </span>
              <span className="text-[10px] text-slate-400">34 tỉnh/thành</span>
            </button>

            {/* Danh sách 34 Tỉnh/Thành phố */}
            {matchedProvinces.length === 0 ? (
              <div className="px-3 py-3 text-[11px] text-slate-500 text-center">
                Nhấn <strong>Enter</strong> để tìm theo tên đường / quận / địa danh
              </div>
            ) : (
              matchedProvinces.map((p) => {
                const isSelected = selectedTarget.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelect({
                        id: p.id,
                        label: p.shortName,
                        center: p.center,
                        zoom: p.isDirectCity ? 13.5 : 12.5,
                      });
                      setQuery(p.shortName);
                      setOpen(false);
                      setGeoError(null);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer ${
                      isSelected ? 'bg-blue-50/70 text-blue-700 font-semibold' : 'text-slate-700'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{p.shortName}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">{p.regionLabel}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
