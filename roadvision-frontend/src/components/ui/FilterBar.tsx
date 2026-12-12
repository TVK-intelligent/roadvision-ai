import React from 'react';

export interface FilterTabItem {
  id: string;
  label: string;
  count?: number;
}

interface FilterBarProps {
  tabs: FilterTabItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  activeColorClass?: string;
  rightSlot?: React.ReactNode;
}

/**
 * Thanh tab lọc trạng thái thống nhất cho các màn hình danh sách nhiệm vụ & hồ sơ.
 */
export const FilterBar: React.FC<FilterBarProps> = ({
  tabs,
  activeTab,
  onTabChange,
  activeColorClass = 'bg-blue-600 text-white border-blue-600 shadow-xs',
  rightSlot,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap flex items-center gap-2 border cursor-pointer ${
                isActive
                  ? activeColorClass
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
};
