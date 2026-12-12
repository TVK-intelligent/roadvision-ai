import React from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui/PageHeader';
import {
  Camera,
  CheckCircle2,
  XCircle,
  Crosshair,
  ShieldAlert,
  Sparkles,
  ArrowRight,
} from 'lucide-react';

export const PhotoGuidePage: React.FC = () => {
  return (
    <div className="flex flex-col gap-5 pb-6">
      {/* 1. Header đồng bộ */}
      <PageHeader
        eyebrow="Mẹo chụp ảnh hiệu quả"
        eyebrowIcon={<Camera className="w-4 h-4 text-cyan-600" />}
        eyebrowClassName="text-cyan-700"
        title="Hướng dẫn chụp ảnh sự cố rõ nét"
        description="Áp dụng 4 mẹo nhỏ dưới đây để hệ thống nhận diện chính xác loại hư hỏng ngay từ lần đầu bạn gửi ảnh."
        rightContent={
          <Link
            to="/report"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Gửi phản ánh ngay</span>
          </Link>
        }
      />

      {/* 2. Cảnh báo an toàn số 1 */}
      <div className="p-4 sm:p-5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="font-bold text-amber-900 text-sm">
            Luôn đặt an toàn của bạn lên hàng đầu
          </h3>
          <p className="text-xs text-amber-800 leading-relaxed">
            Hãy dừng xe gọn vào vỉa hè hoặc lề đường an toàn trước khi rút điện thoại chụp ảnh. <strong>Không dừng xe giữa lòng đường đông đúc</strong> nhé!
          </p>
        </div>
      </div>

      {/* 4. 4 Tiêu Chuẩn Kỹ Thuật Có Sơ Đồ Đồ Họa Minh Họa */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Crosshair className="w-5 h-5 text-blue-600" />
              4 mẹo chụp ảnh giúp nhận diện cực chuẩn
            </h2>
            <p className="text-xs text-slate-500">
              Giúp hệ thống phân biệt rõ ổ gà, vết nứt hay vũng nước và đánh giá đúng mức độ
            </p>
          </div>
        </div>

        {/* Tiêu chuẩn 1: Góc chụp 45° */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-xs font-bold font-mono">
                MẸO 01
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Chụp góc nghiêng 45° – 60° (Tránh chụp thẳng từ trên xuống)
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                Nghiêng nhẹ điện thoại khoảng 45° đến 60° so với mặt đường để thấy rõ cả mép vỡ và độ sâu của hố, giúp hệ thống không bị nhầm với vũng nước phẳng.
              </p>
            </div>

            {/* Sơ đồ hình học SVG góc 45° */}
            <div className="w-full lg:w-72 h-36 bg-slate-950 rounded-2xl p-3 flex items-center justify-center shrink-0 border border-slate-800">
              <svg viewBox="0 0 240 120" className="w-full h-full text-slate-300">
                {/* Mặt đường */}
                <line x1="20" y1="100" x2="220" y2="100" stroke="#475569" strokeWidth="3" />
                {/* Lòng ổ gà */}
                <path d="M 90 100 Q 120 115 150 100" fill="none" stroke="#ef4444" strokeWidth="3" />
                <text x="105" y="118" fill="#ef4444" fontSize="8" fontWeight="bold">Hố sụt</text>
                {/* Vị trí camera */}
                <circle cx="50" cy="30" r="5" fill="#3b82f6" />
                <rect x="42" y="24" width="16" height="12" rx="2" fill="none" stroke="#60a5fa" strokeWidth="2" transform="rotate(-45 50 30)" />
                {/* Tia nhìn 45° */}
                <line x1="55" y1="35" x2="120" y2="105" stroke="#3b82f6" strokeWidth="2" strokeDasharray="4 2" />
                <text x="75" y="55" fill="#60a5fa" fontSize="9" fontWeight="bold">Góc chụp 45°</text>
                {/* Vòm góc */}
                <path d="M 65 30 A 15 15 0 0 1 61 41" fill="none" stroke="#fbbf24" strokeWidth="1.5" />
                <text x="70" y="38" fill="#fbbf24" fontSize="8" fontWeight="bold">45°</text>
              </svg>
            </div>
          </div>

          {/* So sánh Đối chiếu Đúng vs Sai */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>NÊN: Chụp góc nghiêng 45° thấy rõ mép và độ sâu</span>
              </div>
              <p className="text-[11px] text-emerald-700 leading-relaxed">
                Góc nghiêng giúp hệ thống thấy được độ lún và bóng đổ tự nhiên của mặt đường.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>TRÁNH: Chụp thẳng đứng 90° từ trên xuống</span>
              </div>
              <p className="text-[11px] text-rose-700 leading-relaxed">
                Ảnh chụp thẳng từ trên xuống làm chỗ lõm trông phẳng lì, dễ bị nhầm với vũng nước hoặc vệt bóng.
              </p>
            </div>
          </div>
        </div>

        {/* Tiêu chuẩn 2: Cự ly 1 – 2 mét */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-xs font-bold font-mono">
                MẸO 02
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Đứng cách chỗ hỏng 1 – 2 mét (Chiếm khoảng nửa khung hình)
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                Đứng cách vị trí hư hỏng khoảng 1 đến 2 mét để chỗ hỏng nằm gọn khoảng nửa khung hình, vẫn nhìn thấy một phần mặt đường xung quanh.
              </p>
            </div>

            {/* Sơ đồ hình học SVG cự ly */}
            <div className="w-full lg:w-72 h-36 bg-slate-950 rounded-2xl p-3 flex items-center justify-center shrink-0 border border-slate-800">
              <svg viewBox="0 0 240 120" className="w-full h-full text-slate-300">
                {/* Khung máy ảnh */}
                <rect x="25" y="15" width="90" height="90" rx="8" fill="#1e293b" stroke="#3b82f6" strokeWidth="2" strokeDasharray="3 3" />
                <circle cx="70" cy="60" r="22" fill="#ef4444" opacity="0.3" stroke="#ef4444" strokeWidth="2" />
                <text x="48" y="63" fill="#ffffff" fontSize="9" fontWeight="bold">Ổ gà (55%)</text>
                <text x="32" y="30" fill="#38bdf8" fontSize="8">Khung ảnh rõ nét</text>
                {/* Mũi tên khoảng cách */}
                <line x1="140" y1="60" x2="210" y2="60" stroke="#10b981" strokeWidth="2" markerEnd="url(#arrow)" />
                <text x="145" y="52" fill="#10b981" fontSize="9" fontWeight="bold">Cách 1.5m</text>
                <circle cx="215" cy="60" r="4" fill="#10b981" />
                <text x="195" y="78" fill="#94a3b8" fontSize="8">Người chụp</text>
              </svg>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>NÊN: Giữ khoảng cách 1,5m, thấy cả mặt đường xung quanh</span>
              </div>
              <p className="text-[11px] text-emerald-700 leading-relaxed">
                Phần mặt đường xung quanh giúp hệ thống ước lượng kích thước chỗ hỏng chính xác hơn.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>TRÁNH: Đứng quá xa trên 5m hoặc dí máy quá sát</span>
              </div>
              <p className="text-[11px] text-rose-700 leading-relaxed">
                Chụp quá xa làm chỗ hỏng bị mờ nhỏ; chụp quá sát lại mất dấu hiệu nhận biết xung quanh.
              </p>
            </div>
          </div>
        </div>

        {/* Tiêu chuẩn 3: Ánh sáng & Rõ nét */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-xs font-bold font-mono">
              MẸO 03
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Đủ ánh sáng & giữ chắc tay (Không bị nhòe)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Ảnh sáng rõ, không rung tay giúp hệ thống nhìn rõ vết nứt mặt đường thay vì nhầm với bóng cây hay vệt dầu.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>NÊN: Chụp ban ngày hoặc bật đèn flash vào buổi tối</span>
              </div>
              <p className="text-[11px] text-emerald-700 leading-relaxed">
                Ánh sáng rõ tạo độ tương phản tốt giữa nhựa đường và vết nứt, giúp nhận diện chính xác hơn.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>TRÁNH: Chụp ngược nắng gắt hoặc chụp qua kính xe mờ</span>
              </div>
              <p className="text-[11px] text-rose-700 leading-relaxed">
                Chói nắng hoặc kính xe bám bụi sẽ che mất chi tiết hư hỏng trên mặt đường.
              </p>
            </div>
          </div>
        </div>

        {/* Tiêu chuẩn 4: Bật GPS vị trí */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-xs font-bold font-mono">
              MẸO 04
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Bật định vị hoặc kéo ghim đúng chỗ trên bản đồ
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Vị trí chính xác giúp đội kỹ thuật tìm đúng đoạn đường cần sửa mà không mất thời gian hỏi lại.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>NÊN: Bật định vị trên điện thoại khi gửi ảnh</span>
              </div>
              <p className="text-[11px] text-emerald-700 leading-relaxed">
                Nếu ghim chưa trúng chỗ hỏng, bạn có thể kéo nhẹ dấu ghim đỏ trên bản đồ cho chuẩn xác.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>TRÁNH: Tắt định vị và bỏ qua bước chọn điểm trên bản đồ</span>
              </div>
              <p className="text-[11px] text-rose-700 leading-relaxed">
                Thiếu vị trí chính xác sẽ khiến đội xử lý mất nhiều thời gian xác minh lại đoạn đường.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Khối hành động thực hành */}
      <div className="p-6 sm:p-7 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl text-center md:text-left">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Sẵn sàng chụp ngay</span>
          </div>
          <h3 className="text-xl font-bold text-white">
            Thử gửi phản ánh đầu tiên của bạn nhé?
          </h3>
          <p className="text-xs text-blue-100 leading-relaxed">
            Áp dụng góc nghiêng 45° và đứng cách 1–2m ngay bây giờ. Khi phản ánh được duyệt và xử lý xong, bạn sẽ tích lũy thêm điểm uy tín trên bảng vinh danh!
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
          <Link
            to="/leaderboard"
            className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs border border-white/20 transition-all text-center"
          >
            Xem bảng vinh danh
          </Link>
          <Link
            to="/report"
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-white text-blue-700 hover:bg-blue-50 font-bold text-xs shadow-lg transition-all flex items-center justify-center gap-2"
          >
            <span>Gửi phản ánh ngay</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};
export default PhotoGuidePage;
