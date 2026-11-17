import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Search } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
}

export interface SelectGroup {
  label: string;
  options: SelectOption[];
}

export interface SelectDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options?: SelectOption[];
  groups?: SelectGroup[];
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
}

export const SelectDropdown: React.FC<SelectDropdownProps> = ({
  value,
  onChange,
  options = [],
  groups = [],
  placeholder = 'Chọn một tùy chọn...',
  searchable = false,
  searchPlaceholder = 'Tìm kiếm...',
  disabled = false,
  className = '',
  buttonClassName = '',
  menuClassName = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Đóng dropdown khi bấm ra ngoài hoặc nhấn phím ESC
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

  // Gom toàn bộ options phẳng để tìm label hiển thị
  const allOptions: SelectOption[] = [
    ...options,
    ...groups.flatMap((g) => g.options),
  ];

  const selectedOption = allOptions.find((opt) => opt.value === value);
  const displayLabel = selectedOption ? selectedOption.label : placeholder;

  // Lọc theo từ khóa tìm kiếm
  const query = search.trim().toLowerCase();
  const filteredOptions = query
    ? options.filter((opt) => opt.label.toLowerCase().includes(query))
    : options;

  const filteredGroups = groups
    .map((g) => ({
      ...g,
      options: query
        ? g.options.filter((opt) => opt.label.toLowerCase().includes(query))
        : g.options,
    }))
    .filter((g) => g.options.length > 0);

  const hasItems = filteredOptions.length > 0 || filteredGroups.length > 0;

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
    setSearch('');
  };

  return (
    <div className={`relative w-full ${className}`} ref={dropdownRef}>
      {/* Trigger Button - Chuẩn kích thước và giao diện đồng nhất */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setIsOpen(!isOpen);
            if (!isOpen) setSearch('');
          }
        }}
        className={`w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:border-blue-500 cursor-pointer transition-colors flex items-center justify-between text-left disabled:opacity-50 disabled:cursor-not-allowed ${buttonClassName}`}
      >
        <span className="truncate pr-1 flex items-center gap-1.5">
          {selectedOption?.icon}
          <span>{displayLabel}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Menu - Luôn bung xuống dưới (top-full mt-1), không bị nhảy lên trên che UI */}
      {isOpen && (
        <div
          className={`absolute top-full left-0 right-0 min-w-[200px] mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-50 overflow-hidden flex flex-col text-xs animate-in fade-in-50 duration-150 ${menuClassName}`}
        >
          {/* Thanh tìm kiếm bên trong nếu bật searchable */}
          {searchable && (
            <div className="p-2 border-b border-slate-100 bg-slate-50/70">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  placeholder={searchPlaceholder}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-slate-200 rounded-md outline-none focus:border-blue-500 text-slate-800 placeholder-slate-400 font-normal"
                />
              </div>
            </div>
          )}

          {/* Danh sách các tùy chọn cuộn mượt tối đa max-h-60 */}
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 py-1">
            {filteredOptions.length > 0 && (
              <div className="px-1 py-0.5 flex flex-col gap-0.5">
                {filteredOptions.map((opt) => {
                  const isSelected = value === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelect(opt.value)}
                      className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 font-bold'
                          : 'text-slate-800 hover:bg-slate-100 font-medium'
                      }`}
                    >
                      <span className="truncate flex items-center gap-1.5">
                        {opt.icon}
                        <span>{opt.label}</span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0 ml-1">
                        {opt.badge && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredGroups.map((group, gIdx) => (
              <div key={gIdx} className="px-1 py-1">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.label} ({group.options.length})
                </div>
                <div className="flex flex-col gap-0.5">
                  {group.options.map((opt) => {
                    const isSelected = value === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelect(opt.value)}
                        className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-blue-700 font-bold'
                            : 'text-slate-800 hover:bg-slate-100 font-medium'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5">
                          {opt.icon}
                          <span>{opt.label}</span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0 ml-1">
                          {opt.badge && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                              {opt.badge}
                            </span>
                          )}
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {!hasItems && (
              <div className="py-4 text-center text-xs text-slate-400">
                Không tìm thấy tùy chọn phù hợp
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
