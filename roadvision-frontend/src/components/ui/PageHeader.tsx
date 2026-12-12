import React from 'react';

interface PageHeaderProps {
  eyebrow?: string;
  eyebrowIcon?: React.ReactNode;
  eyebrowClassName?: string;
  title: string;
  description?: string;
  rightContent?: React.ReactNode;
}

/**
 * Tiêu đề trang chuẩn SaaS đồng bộ bo góc, khoảng cách và phân cấp chữ cho toàn bộ hệ thống.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  eyebrowIcon,
  eyebrowClassName = 'text-blue-700',
  title,
  description,
  rightContent,
}) => {
  return (
    <div className="bg-white p-5 md:p-6 rounded-xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <div className={`flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider ${eyebrowClassName}`}>
            {eyebrowIcon}
            <span>{eyebrow}</span>
          </div>
        )}
        <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight mt-1">
          {title}
        </h1>
        {description && (
          <p className="text-xs md:text-[13px] text-slate-500 mt-1 leading-relaxed max-w-3xl">
            {description}
          </p>
        )}
      </div>

      {rightContent && (
        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {rightContent}
        </div>
      )}
    </div>
  );
};
