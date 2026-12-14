import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { IncidentStatus } from '../types';

export type SkipStepWarningKind = 'UNVERIFIED_INSPECTION' | 'UNINSPECTED_CONSTRUCTION';

interface ConfirmSkipStepModalProps {
  isOpen: boolean;
  kind: SkipStepWarningKind | null;
  ticketCode?: string;
  currentStatus?: IncidentStatus;
  onCancel: () => void;
  onConfirm: () => void;
}

const STATUS_LABELS: Partial<Record<IncidentStatus, string>> = {
  SUBMITTED: 'Đã tiếp nhận',
  AI_ANALYZED: 'Đã phân tích ảnh',
  VERIFIED: 'Đã xác nhận',
};

/**
 * Modal xác nhận lại khi điều phối viên bỏ qua bước Xác nhận hợp lệ hoặc bước Khảo sát thực địa.
 */
export const ConfirmSkipStepModal: React.FC<ConfirmSkipStepModalProps> = ({
  isOpen,
  kind,
  ticketCode,
  currentStatus,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen || !kind) return null;

  const isUnverifiedInspection = kind === 'UNVERIFIED_INSPECTION';
  const statusLabel = (currentStatus && STATUS_LABELS[currentStatus]) || currentStatus || 'Chưa xác nhận';
  const displayCode = ticketCode ? (ticketCode.startsWith('#') ? ticketCode : `#${ticketCode}`) : '';

  const title = isUnverifiedInspection
    ? 'Sự cố chưa được xác nhận hợp lệ'
    : 'Sự cố chưa có biên bản khảo sát';

  const message = isUnverifiedInspection
    ? `Sự cố ${displayCode} hiện đang ở trạng thái "${statusLabel}" (chưa qua bước Xác nhận hợp lệ). Nếu tiếp tục giao khảo sát ngay, hệ thống sẽ tự động xác nhận hợp lệ và cộng +50 điểm uy tín cho người dân.`
    : `Sự cố ${displayCode} hiện chưa qua bước khảo sát thực địa${
        currentStatus !== 'VERIFIED' ? ` (trạng thái "${statusLabel}", chưa xác nhận hợp lệ)` : ''
      }. Bạn có chắc chắn muốn bỏ qua khảo sát để giao đội thi công xử lý nhanh ngay không?`;

  const confirmLabel = isUnverifiedInspection ? 'Tiếp tục giao khảo sát' : 'Vẫn giao thi công ngay';

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-5 shadow-xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5 text-amber-700">
            <AlertTriangle className="w-5 h-5 shrink-0" strokeWidth={1.75} />
            <h3 className="font-semibold text-sm text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">{message}</p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-medium transition-colors cursor-pointer"
          >
            Hủy, kiểm tra lại
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
