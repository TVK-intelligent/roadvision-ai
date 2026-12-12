import React from 'react';

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: React.ReactNode;
  iconWrapperClassName?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  hint,
  icon,
  iconWrapperClassName = 'bg-slate-100 text-slate-600',
}) => {
  return (
    <div className="bg-white p-4 md:p-5 rounded-xl border border-slate-200/90 shadow-xs flex items-center justify-between gap-3 hover:border-slate-300 transition-colors">
      <div className="min-w-0">
        <span className="text-xs text-slate-500 font-medium block truncate">{label}</span>
        <div className="text-xl md:text-2xl font-bold text-slate-900 mt-1 tracking-tight">
          {value}
        </div>
        {hint && (
          <span className="text-[11px] text-slate-400 mt-0.5 block truncate">{hint}</span>
        )}
      </div>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${iconWrapperClassName}`}>
        {icon}
      </div>
    </div>
  );
};
