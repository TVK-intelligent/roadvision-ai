import React from 'react';
import { IncidentStatus } from '../types';
import { Check, Layers, UserCheck, Hammer, CheckCircle2, AlertTriangle, XCircle, ShieldCheck, FileCheck, Archive, Compass, RefreshCw, Zap } from 'lucide-react';

interface TimelineProps {
  status: IncidentStatus;
  isRework?: boolean;
  reworkCount?: number;
  isDisputed?: boolean;
  isInspectionSkipped?: boolean;
  rejectionReason?: string;
}

interface StepDef {
  key: string;
  stepNum: number;
  label: string;
  subLabel: (status: IncidentStatus, isRework?: boolean, reworkCount?: number) => string;
  icon: React.ReactNode;
}

const STEPS: StepDef[] = [
  {
    key: 'SUBMITTED',
    stepNum: 1,
    label: '1. Gửi phản ánh',
    subLabel: () => 'Đã tiếp nhận',
    icon: <Check className="w-3.5 h-3.5" />,
  },
  {
    key: 'AI_ANALYZED',
    stepNum: 2,
    label: '2. Nhận diện ảnh',
    subLabel: () => 'Phân tích tự động',
    icon: <Layers className="w-3.5 h-3.5" />,
  },
  {
    key: 'VERIFIED',
    stepNum: 3,
    label: '3. Xác nhận',
    subLabel: () => 'Kiểm tra thông tin',
    icon: <FileCheck className="w-3.5 h-3.5" />,
  },
  {
    key: 'INSPECTION',
    stepNum: 4,
    label: '4. Khảo sát',
    subLabel: (status) => {
      if (status === 'INSPECTION_ASSIGNED') return 'Chờ khảo sát';
      if (status === 'INSPECTING') return 'Đang khảo sát';
      if (status === 'INSPECTED') return 'Đã khảo sát';
      return 'Kiểm tra thực tế';
    },
    icon: <Compass className="w-3.5 h-3.5" />,
  },
  {
    key: 'ASSIGNED',
    stepNum: 5,
    label: '5. Giao đội sửa',
    subLabel: () => 'Phân công đội',
    icon: <UserCheck className="w-3.5 h-3.5" />,
  },
  {
    key: 'IN_PROGRESS',
    stepNum: 6,
    label: '6. Sửa chữa',
    subLabel: (status, isRework, reworkCount) => {
      if (status === 'REWORK_REQUIRED') return 'Cần làm lại';
      if (status === 'PENDING_ACCEPTANCE' || status === 'PENDING_INSPECTION') return 'Chờ nghiệm thu';
      if (isRework) return reworkCount ? `Sửa lại (lần ${reworkCount})` : 'Đang sửa lại';
      return 'Đang sửa chữa';
    },
    icon: <Hammer className="w-3.5 h-3.5" />,
  },
  {
    key: 'CLOSED',
    stepNum: 7,
    label: '7. Hoàn tất',
    subLabel: (status) => {
      if (status === 'CLOSED') return 'Đã hoàn thành';
      if (status === 'REWORK_REQUIRED') return 'Cần sửa lại';
      return 'Kiểm tra kết quả';
    },
    icon: <ShieldCheck className="w-3.5 h-3.5" />,
  },
];

export const Timeline: React.FC<TimelineProps> = ({ status, isRework, reworkCount, isDisputed, isInspectionSkipped, rejectionReason }) => {
  const getStageIndex = (s: IncidentStatus): number => {
    switch (s) {
      case 'SUBMITTED':
        return 0;
      case 'AI_ANALYZED':
        return 1;
      case 'VERIFIED':
        return 2;
      case 'INSPECTION_ASSIGNED':
      case 'INSPECTING':
      case 'INSPECTED':
        return 3;
      case 'ASSIGNED':
        return 4;
      case 'IN_PROGRESS':
      case 'PENDING_INSPECTION':
      case 'PENDING_ACCEPTANCE':
        return 5;
      case 'REWORK_REQUIRED':
        return 5;
      case 'RESOLVED':
      case 'CLOSED':
        return 6;
      case 'REJECTED':
        return 0;
      default:
        return 0;
    }
  };

  const currentIndex = getStageIndex(status);
  const isAllDone = status === 'CLOSED' || status === 'RESOLVED';

  // Nếu bị từ chối tiếp nhận hoặc người dân thu hồi phản ánh
  if (status === 'REJECTED') {
    const isWithdrawn = Boolean(rejectionReason && rejectionReason.toLowerCase().includes('thu hồi'));
    return (
      <div
        className={`w-full rounded-lg p-4 flex items-center justify-between text-xs shadow-xs border ${
          isWithdrawn
            ? 'bg-slate-50 border-slate-300 text-slate-800'
            : 'bg-rose-50 border-rose-200 text-rose-900'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <XCircle className={`w-5 h-5 shrink-0 ${isWithdrawn ? 'text-slate-500' : 'text-rose-600'}`} />
          <div>
            <span className={`font-semibold uppercase tracking-wide ${isWithdrawn ? 'text-slate-800' : 'text-rose-800'}`}>
              {isWithdrawn
                ? 'Phản ánh đã được thu hồi'
                : 'Phản ánh chưa thể tiếp nhận'}
            </span>
            <p className="text-slate-600 text-xs mt-0.5">
              {rejectionReason || 'Sự cố chưa thuộc phạm vi xử lý, ảnh chưa rõ hoặc thông tin chưa phù hợp.'}
            </p>
          </div>
        </div>
        <span
          className={`font-mono font-medium px-2 py-0.5 rounded text-xs ${
            isWithdrawn ? 'bg-slate-200 text-slate-700' : 'bg-rose-100 text-rose-700'
          }`}
        >
          {isWithdrawn ? 'Đã thu hồi' : 'Đã từ chối'}
        </span>
      </div>
    );
  }

  return (
    <div className={`w-full rounded-lg p-4 sm:p-5 border shadow-xs transition-colors ${
      isAllDone ? 'bg-gradient-to-b from-emerald-50/20 via-white to-white border-emerald-200/90' : 'bg-white border-slate-200'
    }`}>
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            Tiến trình xử lý sự cố (7 bước)
          </span>
          {isDisputed && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[11px] font-medium border border-rose-200">
              <AlertTriangle className="w-3 h-3" /> Đang góp ý sửa lại
            </span>
          )}
          {isInspectionSkipped && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[11px] font-semibold border border-amber-200">
              <Zap className="w-3 h-3 fill-amber-500 text-amber-600" /> Xử lý nhanh: Bỏ qua khảo sát
            </span>
          )}
          {status === 'REWORK_REQUIRED' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 text-[11px] font-medium border border-rose-300">
              <RefreshCw className="w-3 h-3 animate-spin" /> Cần sửa lại {reworkCount ? `(Lần ${reworkCount})` : ''}
            </span>
          )}
          {isRework && status === 'IN_PROGRESS' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[11px] font-medium border border-amber-200">
              Đang sửa lại {reworkCount ? `lần ${reworkCount}` : ''}
            </span>
          )}
          {isAllDone && Boolean(reworkCount && reworkCount > 0) && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[11px] font-medium border border-emerald-300">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Đã hoàn thành sau lần sửa lại #{reworkCount}
            </span>
          )}
        </div>
        {isAllDone ? (
          <span className="font-mono text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-300 flex items-center gap-1.5 shadow-2xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Đã hoàn thành 7 / 7
          </span>
        ) : (
          <span className="font-mono text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
            Bước {currentIndex + 1} / 7
          </span>
        )}
      </div>

      {/* Dải Stepper 7 bước với đường nối */}
      <div className="relative">
        <div className="grid grid-cols-4 md:grid-cols-7 gap-2">
          {STEPS.map((step, idx) => {
            const isCompleted = isAllDone || idx < currentIndex;
            const isCurrent = !isAllDone && idx === currentIndex;

            return (
              <div key={step.key} className="flex flex-col items-center text-center relative group">
                {/* Đường nối giữa các bước */}
                {idx > 0 && (
                  <div
                    className={`absolute top-4 -left-1/2 w-full h-[2px] -z-0 transition-colors ${
                      isAllDone
                        ? 'bg-emerald-500'
                        : idx <= currentIndex
                        ? 'bg-blue-600'
                        : 'bg-slate-200'
                    }`}
                  />
                )}

                {/* Node biểu tượng */}
                <div
                  className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                    isInspectionSkipped && step.key === 'INSPECTION'
                      ? 'bg-amber-100 text-amber-700 border border-amber-300 ring-2 ring-amber-50'
                      : isAllDone
                      ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-100'
                      : isCompleted
                      ? 'bg-blue-600 text-white'
                      : isCurrent
                      ? 'bg-blue-600 text-white ring-2 ring-blue-100'
                      : 'bg-slate-100 text-slate-400 border border-slate-200'
                  }`}
                >
                  {isInspectionSkipped && step.key === 'INSPECTION' ? (
                    <Zap className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                  ) : isCompleted ? (
                    <Check className="w-4 h-4 text-white" />
                  ) : (
                    step.icon
                  )}
                </div>

                {/* Tên bước */}
                <span
                  className={`text-[11px] sm:text-xs mt-2 font-medium line-clamp-1 transition-colors ${
                    isInspectionSkipped && step.key === 'INSPECTION'
                      ? 'text-amber-800 font-semibold'
                      : isAllDone
                      ? 'text-emerald-900 font-semibold'
                      : isCurrent
                      ? 'text-blue-700 font-semibold'
                      : isCompleted
                      ? 'text-slate-800'
                      : 'text-slate-400'
                  }`}
                >
                  {isInspectionSkipped && step.key === 'INSPECTION' ? '4. Khảo sát (Bỏ qua)' : step.label}
                </span>

                {/* Trạng thái phụ */}
                <span
                  className={`text-[10px] mt-0.5 line-clamp-1 ${
                    isInspectionSkipped && step.key === 'INSPECTION'
                      ? 'text-amber-600 font-medium'
                      : isAllDone
                      ? 'text-emerald-600 font-medium'
                      : isCurrent
                      ? 'text-blue-600 font-medium'
                      : isCompleted
                      ? 'text-emerald-600 font-medium'
                      : 'text-slate-400'
                  }`}
                >
                  {isInspectionSkipped && step.key === 'INSPECTION'
                    ? 'Xử lý nhanh'
                    : isCurrent
                    ? step.subLabel(status, isRework, reworkCount)
                    : isCompleted
                    ? 'Hoàn tất'
                    : 'Chờ xử lý'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
