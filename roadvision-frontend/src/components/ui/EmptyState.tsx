import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => {
  return (
    <div className="py-14 px-4 text-center bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col items-center gap-3">
      <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400">
        {icon}
      </div>
      <div className="space-y-1">
        <h3 className="font-semibold text-sm text-slate-900">{title}</h3>
        {description && (
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
};
