import React from 'react';
import { Link } from 'react-router-dom';

export interface HorizontalBarItem {
  id: string;
  label: string;
  value: number;
  barClass: string;
  badgeText?: string;
  to?: string;
}

interface HorizontalBarChartProps {
  title: string;
  subtitle?: string;
  items: HorizontalBarItem[];
  headerAction?: React.ReactNode;
  footerSlot?: React.ReactNode;
  emptyText?: string;
}

export const HorizontalBarChart: React.FC<HorizontalBarChartProps> = ({
  title,
  subtitle,
  items,
  headerAction,
  footerSlot,
  emptyText = 'Chưa có dữ liệu phân bổ',
}) => {
  const maxValue = Math.max(1, ...items.map((item) => item.value));
  const totalValue = items.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="bg-white p-5 md:p-6 rounded-xl border border-slate-200/90 shadow-xs flex flex-col justify-between gap-4 h-full">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {totalValue === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const widthPct = item.value === 0 ? 0 : Math.max(4, Math.round((item.value / maxValue) * 100));
            const sharePct = totalValue > 0 ? Math.round((item.value / totalValue) * 100) : 0;

            const row = (
              <div className="group space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-slate-700 group-hover:text-slate-950 truncate">
                      {item.label}
                    </span>
                    {item.badgeText && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 shrink-0">
                        {item.badgeText}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono">
                    <span className="font-bold text-slate-900">{item.value}</span>
                    <span className="text-[11px] text-slate-400 w-9 text-right">{sharePct}%</span>
                  </div>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${item.barClass}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );

            return item.to ? (
              <Link key={item.id} to={item.to} className="block rounded-md hover:bg-slate-50/80 -mx-1.5 px-1.5 py-0.5 transition-colors">
                {row}
              </Link>
            ) : (
              <div key={item.id}>{row}</div>
            );
          })}
        </div>
      )}

      {footerSlot && <div className="pt-2 border-t border-slate-100">{footerSlot}</div>}
    </div>
  );
};
