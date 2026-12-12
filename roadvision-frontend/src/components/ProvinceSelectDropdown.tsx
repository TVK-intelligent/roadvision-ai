import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Check, Search } from 'lucide-react';
import { NATIONAL_34_PROVINCES, Province34 } from '../data/national34Provinces';

export type NationalProvince = Province34;

export interface ProvinceSelectDropdownProps {
  value: string;
  onChange: (provinceId: string) => void;
  regionFilter?: 'ALL' | 'NORTH' | 'CENTRAL' | 'SOUTH';
  provinces?: NationalProvince[];
  className?: string;
  placeholder?: string;
  showAllOption?: boolean;
}

export const ProvinceSelectDropdown: React.FC<ProvinceSelectDropdownProps> = ({
  value,
  onChange,
  regionFilter = 'ALL',
  provinces,
  className = '',
  placeholder = 'Chọn tỉnh / thành phố',
  showAllOption = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Danh sách các tỉnh theo miền nếu không truyền prop provinces
  const availableProvinces = useMemo(() => {
    if (provinces) return provinces;
    if (regionFilter === 'ALL') return NATIONAL_34_PROVINCES;
    return NATIONAL_34_PROVINCES.filter((p) => p.region === regionFilter);
  }, [provinces, regionFilter]);

  // Đóng khi click ngoài hoặc nhấn ESC
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Nhãn hiển thị của nút
  const selectedProvince = availableProvinces.find((p) => p.id === value);
  const label =
    value === 'ALL'
      ? regionFilter === 'ALL'
        ? '🌐 Toàn quốc (34 tỉnh/thành)'
        : `🌐 Tất cả (${availableProvinces.length} tỉnh/thành)`
      : selectedProvince
      ? `${selectedProvince.isDirectCity ? '⭐ ' : ''}${selectedProvince.name}`
      : placeholder;

  const query = search.trim().toLowerCase();
  const directCities = availableProvinces.filter(
    (p) =>
      p.isDirectCity &&
      (!query ||
        p.name.toLowerCase().includes(query) ||
        p.shortName.toLowerCase().includes(query))
  );

  const regularProvinces = availableProvinces.filter(
    (p) =>
      !p.isDirectCity &&
      (!query ||
        p.name.toLowerCase().includes(query) ||
        p.shortName.toLowerCase().includes(query) ||
        (p.mergedFrom && p.mergedFrom.toLowerCase().includes(query)))
  );

  const handleSelect = (id: string) => {
    onChange(id);
    setIsOpen(false);
    setSearch('');
  };

  return (
    <div className={`relative w-full ${className}`} ref={dropdownRef}>
      {/* Nút bấm hiển thị - Đồng nhất với toàn bộ hệ thống */}
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) setSearch('');
        }}
        className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-bold focus:outline-none focus:border-blue-500 cursor-pointer transition-colors flex items-center justify-between text-left shadow-2xs"
      >
        <span className="truncate pr-1">{label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Menu dropdown - Luôn bung xuống dưới cố định (top-full mt-1), KHÔNG bắn lên trên */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 sm:min-w-[280px] mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-50 overflow-hidden flex flex-col text-xs animate-in fade-in-50 duration-150">
          {/* Ô tìm kiếm nhanh */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                placeholder="Tìm nhanh tỉnh thành..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-slate-200 rounded-md outline-none focus:border-blue-500 text-slate-800 placeholder-slate-400 font-normal"
              />
            </div>
          </div>

          {/* Danh sách cuộn mượt tối đa max-h-60 */}
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 py-1">
            {showAllOption && !query && (
              <div className="px-1 py-0.5">
                <button
                  type="button"
                  onClick={() => handleSelect('ALL')}
                  className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between transition-colors cursor-pointer ${
                    value === 'ALL'
                      ? 'bg-blue-50 text-blue-700 font-bold'
                      : 'text-slate-800 hover:bg-slate-100 font-medium'
                  }`}
                >
                  <span>
                    🌐{' '}
                    {regionFilter === 'ALL'
                      ? 'Tất cả (34 tỉnh/thành)'
                      : `Tất cả (${availableProvinces.length} tỉnh/thành)`}
                  </span>
                  {value === 'ALL' && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                </button>
              </div>
            )}

            {directCities.length > 0 && (
              <div className="px-1 py-1">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Thành phố trực thuộc Trung ương ({directCities.length})
                </div>
                <div className="flex flex-col gap-0.5">
                  {directCities.map((p) => {
                    const isSelected = value === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelect(p.id)}
                        className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-blue-700 font-bold'
                            : 'text-slate-800 hover:bg-slate-100 font-medium'
                        }`}
                      >
                        <span className="truncate">⭐ {p.name}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {regularProvinces.length > 0 && (
              <div className="px-1 py-1">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Tỉnh, thành phố ({regularProvinces.length})
                </div>
                <div className="flex flex-col gap-0.5">
                  {regularProvinces.map((p) => {
                    const isSelected = value === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelect(p.id)}
                        className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-blue-700 font-bold'
                            : 'text-slate-800 hover:bg-slate-100 font-medium'
                        }`}
                      >
                        <div className="truncate flex flex-col">
                          <span>{p.name}</span>
                          {p.mergedFrom && (
                            <span className="text-[10px] text-slate-400 font-normal">
                              ({p.mergedFrom})
                            </span>
                          )}
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {directCities.length === 0 && regularProvinces.length === 0 && (
              <div className="py-4 text-center text-xs text-slate-400">
                Không tìm thấy tỉnh, thành nào
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
