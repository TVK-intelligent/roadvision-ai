import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Cpu,
  ShieldCheck,
  Compass,
  Truck,
  Wrench,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  MapPin,
  Clock,
  Star,
  Sparkles,
} from 'lucide-react';

interface JourneyPhase {
  step: string;
  title: string;
  shortTitle: string;
  actor: string;
  actorTone: string;
  desc: string;
  outputs: string[];
  icon: React.ReactNode;
  activeRing: string;
  activeBg: string;
  accentText: string;
}

const PHASES: JourneyPhase[] = [
  {
    step: '01',
    title: 'Người dân gửi phản ánh tại hiện trường',
    shortTitle: 'Gửi phản ánh',
    actor: 'Người dân',
    actorTone: 'bg-sky-50 text-sky-700 border-sky-200',
    desc: 'Bạn chỉ cần chụp ảnh vị trí đường hư hỏng và chọn điểm trên bản đồ. Hệ thống tự nhận diện địa chỉ và nhắc nếu xung quanh đã có người báo trước đó.',
    outputs: ['Ghi nhận phản ánh ngay lập tức', 'Tự động lấy vị trí & địa chỉ đường', 'Kiểm tra tránh báo trùng trong 50m'],
    icon: <Camera className="w-4 h-4" />,
    activeRing: 'ring-sky-200 border-sky-400',
    activeBg: 'bg-sky-600 text-white border-sky-600',
    accentText: 'text-sky-600',
  },
  {
    step: '02',
    title: 'Hệ thống tự động nhận diện hư hỏng từ ảnh',
    shortTitle: 'Tự nhận diện',
    actor: 'Hệ thống thông minh',
    actorTone: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    desc: 'Ngay khi ảnh được tải lên, hệ thống tự động nhận biết đó là ổ gà, vết nứt, ngập úng hay vật cản, khoanh sát vị trí hư hại và ước tính mức độ nguy hiểm.',
    outputs: ['Phân loại đúng 4 nhóm hư hỏng', 'Khoanh sát vùng đường bị hư hại', 'Ước tính nhanh mức độ nguy hiểm'],
    icon: <Cpu className="w-4 h-4" />,
    activeRing: 'ring-indigo-200 border-indigo-400',
    activeBg: 'bg-indigo-600 text-white border-indigo-600',
    accentText: 'text-indigo-600',
  },
  {
    step: '03',
    title: 'Cán bộ quản lý kiểm tra & xác nhận phản ánh',
    shortTitle: 'Xác nhận',
    actor: 'Cán bộ quản lý',
    actorTone: 'bg-blue-50 text-blue-700 border-blue-200',
    desc: 'Cán bộ quản lý xem lại ảnh và vị trí để xác nhận phản ánh đúng thực tế, xếp mức ưu tiên xử lý sớm và cộng ngay 50 điểm uy tín cho người gửi.',
    outputs: ['Xác nhận phản ánh đúng sự thật', 'Thưởng ngay +50 điểm uy tín', 'Loại bỏ các tin báo sai sự thật'],
    icon: <ShieldCheck className="w-4 h-4" />,
    activeRing: 'ring-blue-200 border-blue-400',
    activeBg: 'bg-blue-600 text-white border-blue-600',
    accentText: 'text-blue-600',
  },
  {
    step: '04',
    title: 'Đội khảo sát tới tận nơi đo đạc thực tế',
    shortTitle: 'Khảo sát',
    actor: 'Đội khảo sát',
    actorTone: 'bg-teal-50 text-teal-700 border-teal-200',
    desc: 'Nhân viên kỹ thuật đến đúng vị trí sự cố để đo kích thước thực tế (dài, rộng, sâu), chụp ảnh bổ sung và tính lượng vật liệu cần dùng để sửa chữa.',
    outputs: ['Đo kích thước dài × rộng × sâu thực tế', 'Tính toán vật liệu & cách sửa phù hợp', 'Lập biên bản kèm ảnh tại hiện trường'],
    icon: <Compass className="w-4 h-4" />,
    activeRing: 'ring-teal-200 border-teal-400',
    activeBg: 'bg-teal-600 text-white border-teal-600',
    accentText: 'text-teal-600',
  },
  {
    step: '05',
    title: 'Giao việc cho đội sửa chữa gần nhất',
    shortTitle: 'Giao đội sửa',
    actor: 'Điều phối viên',
    actorTone: 'bg-amber-50 text-amber-700 border-amber-200',
    desc: 'Hệ thống gợi ý tổ thi công ở gần vị trí sự cố nhất và đang ít việc để điều động kịp thời, kèm thời hạn hoàn thành rõ ràng để người dân dễ theo dõi.',
    outputs: ['Chọn đội sửa chữa ở gần hiện trường nhất', 'Ấn định rõ thời hạn hoàn thành', 'Tự động nhắc việc nếu chậm tiến độ'],
    icon: <Truck className="w-4 h-4" />,
    activeRing: 'ring-amber-200 border-amber-400',
    activeBg: 'bg-amber-600 text-white border-amber-600',
    accentText: 'text-amber-600',
  },
  {
    step: '06',
    title: 'Tiến hành sửa chữa & cập nhật ảnh hoàn thiện',
    shortTitle: 'Sửa chữa',
    actor: 'Đội thi công',
    actorTone: 'bg-orange-50 text-orange-700 border-orange-200',
    desc: 'Đội thi công chụp ảnh trước khi làm, tiến hành vá nhựa khắc phục mặt đường, chụp ảnh sau khi sửa xong và gửi lên để kiểm tra chất lượng.',
    outputs: ['Có đầy đủ ảnh trước & sau khi sửa', 'Cập nhật tiến độ công khai theo thời gian thực', 'Yêu cầu làm lại ngay nếu sửa chưa đạt'],
    icon: <Wrench className="w-4 h-4" />,
    activeRing: 'ring-orange-200 border-orange-400',
    activeBg: 'bg-orange-600 text-white border-orange-600',
    accentText: 'text-orange-600',
  },
  {
    step: '07',
    title: 'Kiểm tra chất lượng, hoàn tất & người dân đánh giá',
    shortTitle: 'Hoàn thành',
    actor: 'Quản lý & Người dân',
    actorTone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    desc: 'So sánh trực tiếp ảnh trước và sau sửa chữa để xác nhận hoàn thành, tặng thêm 100 điểm uy tín và mời người dân chấm điểm mức độ hài lòng.',
    outputs: ['Đối chiếu rõ ràng ảnh Trước / Sau', 'Tặng thêm +100 điểm uy tín', 'Người dân đánh giá hài lòng 5 sao'],
    icon: <CheckCircle2 className="w-4 h-4" />,
    activeRing: 'ring-emerald-200 border-emerald-400',
    activeBg: 'bg-emerald-600 text-white border-emerald-600',
    accentText: 'text-emerald-600',
  },
];

const STEP_STATUS_BADGES = [
  { label: 'Đã tiếp nhận', tone: 'bg-sky-500/20 text-sky-300 border-sky-400/40' },
  { label: 'Đã nhận diện ảnh', tone: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40' },
  { label: 'Đã xác nhận', tone: 'bg-blue-500/20 text-blue-300 border-blue-400/40' },
  { label: 'Đã khảo sát', tone: 'bg-teal-500/20 text-teal-300 border-teal-400/40' },
  { label: 'Đã giao đội sửa', tone: 'bg-amber-500/20 text-amber-300 border-amber-400/40' },
  { label: 'Chờ kiểm tra xong', tone: 'bg-orange-500/20 text-orange-300 border-orange-400/40' },
  { label: 'Đã hoàn thành', tone: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' },
];

const StepLiveHud: React.FC<{ stepIdx: number }> = ({ stepIdx }) => {
  const statusBadge = STEP_STATUS_BADGES[stepIdx];

  return (
    <div className="relative h-full min-h-[224px] rounded-xl bg-slate-900 border border-slate-700/80 p-4 text-slate-100 overflow-hidden flex flex-col justify-between shadow-inner">
      {/* Thanh tiêu đề minh họa phía trên — 100% tiếng Việt */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 border-b border-slate-800 pb-2 mb-3">
        <span className="inline-flex items-center gap-1.5 text-slate-200 font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Bước 0{stepIdx + 1} · Phiếu #RC-3028
        </span>
        <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${statusBadge.tone}`}>
          {statusBadge.label}
        </span>
      </div>

      {/* Bước 01: Gửi phản ánh + Định vị bản đồ */}
      {stepIdx === 0 && (
        <div className="flex-1 flex flex-col justify-center gap-2.5">
          <div className="relative h-24 rounded-lg overflow-hidden border border-sky-400/40 bg-slate-800">
            <img src="/images/ui/pothole-ai.jpg" alt="Ảnh người dân chụp" className="w-full h-full object-cover opacity-85" />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-9 h-9 rounded-full border-2 border-sky-400/90 flex items-center justify-center bg-sky-500/25">
                <MapPin className="w-4 h-4 text-sky-300" />
              </div>
              <span className="absolute w-12 h-12 rounded-full border border-sky-400 rv-animate-ripple" />
            </div>
            <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] text-sky-300">
              Đã ghim vị trí trên bản đồ
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-slate-300">
              Báo trùng quanh 50m: <span className="text-emerald-400 font-semibold">Không</span>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-slate-300">
              Ảnh chụp: <span className="text-sky-300 font-semibold">Rõ nét</span>
            </div>
          </div>
        </div>
      )}

      {/* Bước 02: Hệ thống tự động nhận diện từ ảnh */}
      {stepIdx === 1 && (
        <div className="flex-1 flex flex-col justify-center gap-2.5">
          <div className="relative h-24 rounded-lg overflow-hidden border border-indigo-400/50 bg-slate-800">
            <img src="/images/ui/pothole-ai.jpg" alt="Hệ thống nhận diện sự cố" className="w-full h-full object-cover brightness-95" />
            <div className="absolute top-[22%] left-[24%] w-[52%] h-[56%] border border-dashed border-rose-400 rounded-xs">
              <span className="absolute -top-[1.5px] -left-[1.5px] w-2 h-2 border-t-2 border-l-2 border-rose-400" />
              <span className="absolute -bottom-[1.5px] -right-[1.5px] w-2 h-2 border-b-2 border-r-2 border-rose-400" />
            </div>
            <div className="rv-animate-laser-y absolute left-0 right-0 h-[2px] bg-indigo-400 shadow-[0_0_10px_2px_rgba(129,140,248,0.95)]" />
            <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-rose-600/95 text-[10px] font-bold text-white">
              Ổ gà · 96%
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] bg-slate-800/90 rounded-lg px-3 py-1.5 border border-slate-700">
            <span className="text-indigo-300 inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Đã khoanh sát vùng hư hại
            </span>
            <span className="text-emerald-400 font-semibold">Chưa tới 1 giây</span>
          </div>
        </div>
      )}

      {/* Bước 03: Cán bộ xác nhận & cộng +50 điểm uy tín */}
      {stepIdx === 2 && (
        <div className="flex-1 flex flex-col justify-center gap-2.5">
          <div className="p-3 rounded-lg bg-slate-800/90 border border-blue-500/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Phản ánh đúng thực tế</span>
              <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-400/40 text-[10px] font-bold">
                Ưu tiên khẩn cấp
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">✓ Đã duyệt xử lý</span>
              <span className="px-2.5 py-1 rounded bg-slate-700/80 text-slate-400 line-through">Tin báo sai</span>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/30 flex items-center justify-between text-xs">
            <span className="text-amber-300 font-medium inline-flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> Thưởng điểm uy tín cho người gửi
            </span>
            <span className="font-bold text-amber-300">+50 điểm</span>
          </div>
        </div>
      )}

      {/* Bước 04: Đội khảo sát tới hiện trường đo đạc & chụp ảnh lập biên bản */}
      {stepIdx === 3 && (
        <div className="flex-1 flex flex-col justify-center gap-2.5">
          <div className="grid grid-cols-12 gap-2.5 items-center">
            <div className="col-span-5 relative h-24 rounded-lg overflow-hidden border border-teal-400/50 bg-slate-800">
              <img src="/images/ui/pothole-ai.jpg" alt="Đo đạc hiện trường" className="w-full h-full object-cover opacity-90" />
              <div className="absolute inset-x-2 top-1/2 border-t-2 border-dashed border-teal-300" />
              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-[9px] font-semibold text-teal-300">
                Đo tại hiện trường
              </span>
            </div>
            <div className="col-span-7 flex flex-col gap-1.5">
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="py-1.5 px-1 rounded-lg bg-slate-800 border border-teal-500/35">
                  <div className="text-[9px] text-slate-400">Dài</div>
                  <div className="text-xs font-bold text-teal-300">1,3 m</div>
                </div>
                <div className="py-1.5 px-1 rounded-lg bg-slate-800 border border-teal-500/35">
                  <div className="text-[9px] text-slate-400">Rộng</div>
                  <div className="text-xs font-bold text-teal-300">0,9 m</div>
                </div>
                <div className="py-1.5 px-1 rounded-lg bg-slate-800 border border-rose-500/35">
                  <div className="text-[9px] text-slate-400">Sâu</div>
                  <div className="text-xs font-bold text-rose-400">11 cm</div>
                </div>
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-teal-500/15 border border-teal-400/30 text-[11px] text-teal-200 font-medium">
                Phương án: Cắt mép & vá nhựa nóng
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] bg-slate-800/90 border border-slate-700 rounded-lg px-3 py-1.5">
            <span className="text-slate-300">Đội Khảo Sát 1 đã lập biên bản</span>
            <span className="text-teal-400 font-semibold">Sẵn sàng sửa ✓</span>
          </div>
        </div>
      )}

      {/* Bước 05: Giao việc cho đội sửa chữa gần nhất & hẹn giờ hoàn thành */}
      {stepIdx === 4 && (
        <div className="flex-1 flex flex-col justify-center gap-2.5">
          <div className="p-3 rounded-lg bg-slate-800/95 border border-amber-400/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Đội Thi Công 1 · Trung tâm</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] font-semibold">
                Gần nhất · 1,4 km
              </span>
            </div>
            {/* Minh họa tuyến điều động trực quan */}
            <div className="flex items-center gap-2 text-[10px] text-amber-200 pt-0.5">
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 font-semibold">Trạm đội</span>
              <div className="flex-1 h-0.5 bg-gradient-to-r from-amber-400 to-rose-400 relative">
                <span className="absolute -top-1 right-0 w-2 h-2 rounded-full bg-rose-400 animate-ping" />
              </div>
              <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200 font-semibold">Điểm sự cố</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-slate-300 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Hẹn xong: <strong className="text-amber-300">24 giờ</strong></span>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-slate-300">
              Trạng thái: <strong className="text-emerald-400">Đang xuất phát</strong>
            </div>
          </div>
        </div>
      )}

      {/* Bước 06: Tiến hành sửa chữa tại hiện trường (3 công đoạn rõ ràng) */}
      {stepIdx === 5 && (
        <div className="flex-1 flex flex-col justify-center gap-2.5">
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-800/90 border border-emerald-500/30">
              <span className="text-slate-200">1. Đặt rào chắn & vệ sinh hố sụt</span>
              <span className="text-emerald-400 font-semibold">Xong ✓</span>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-800/90 border border-emerald-500/30">
              <span className="text-slate-200">2. Rải nhựa nóng & lu phẳng mặt đường</span>
              <span className="text-emerald-400 font-semibold">Xong ✓</span>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-orange-500/15 border border-orange-400/50">
              <span className="text-orange-200 font-medium">3. Chụp ảnh sau sửa & gửi kiểm tra</span>
              <span className="text-orange-300 font-semibold animate-pulse">Đang gửi...</span>
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full w-[85%] rounded-full bg-gradient-to-r from-orange-500 to-emerald-400" />
          </div>
        </div>
      )}

      {/* Bước 07: Nghiệm thu Trước / Sau, đóng phiếu & cộng điểm + đánh giá */}
      {stepIdx === 6 && (
        <div className="flex-1 flex flex-col justify-center gap-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="relative h-24 rounded-lg overflow-hidden border border-rose-400/45">
              <img src="/images/ui/pothole-ai.jpg" alt="Trước khi sửa" className="w-full h-full object-cover opacity-85" />
              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-rose-950/90 text-[10px] font-semibold text-rose-200">
                Trước khi sửa
              </span>
            </div>
            <div className="relative h-24 rounded-lg overflow-hidden border border-emerald-400/75">
              <img src="/uploads/incidents/fresh_asphalt_patch.jpg" alt="Sau khi sửa" className="w-full h-full object-cover" />
              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-emerald-950/90 text-[10px] font-semibold text-emerald-200">
                Sau khi sửa ✓
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] bg-emerald-500/15 border border-emerald-400/35 rounded-lg px-3 py-1.5">
            <span className="text-emerald-300 font-semibold">★★★★★ Người dân hài lòng</span>
            <span className="text-amber-300 font-bold">+100 điểm uy tín</span>
          </div>
        </div>
      )}
    </div>
  );
};

export const JourneySevenStepsShowcase: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });
  const [activeStep, setActiveStep] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  useEffect(() => {
    if (visible) return;
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || isPaused) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % PHASES.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [visible, isPaused]);

  const current = PHASES[activeStep];

  return (
    <section
      ref={sectionRef}
      className="bg-white p-6 md:p-7 rounded-xl border border-slate-200/90 shadow-xs flex flex-col gap-6 overflow-hidden"
    >
      {/* Header + nút điều khiển phát/dừng */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all duration-500 ease-out ${
          visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
        }`}
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Hành trình xử lý khép kín 7 giai đoạn
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Bấm hoặc di chuột vào từng bước để xem chi tiết vai trò phụ trách và kết quả xử lý minh bạch
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {isPaused ? <Play className="w-3 h-3 text-blue-600" /> : <Pause className="w-3 h-3 text-blue-600" />}
            <span>{isPaused ? 'Tự chạy' : 'Tạm dừng'}</span>
          </button>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200/80 text-[11px] font-mono font-bold text-blue-700">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
            {current.step} / 07
          </span>
        </div>
      </div>

      {/* Tầng 1: Thanh Timeline 7 mốc tương tác */}
      <div className="relative pt-1">
        <div className="hidden lg:block absolute top-6 left-8 right-8 h-1 bg-slate-100 rounded-full pointer-events-none">
          <div
            style={{ width: visible ? `${((activeStep + 1) / PHASES.length) * 100}%` : '0%' }}
            className="h-full bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500 rounded-full transition-all duration-500 ease-out"
          />
          {visible && !isPaused && (
            <span className="rv-animate-flow-dot absolute -top-[3px] w-2.5 h-2.5 rounded-full bg-blue-600 shadow-[0_0_10px_rgba(37,99,235,0.9)] ring-2 ring-white" />
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 relative">
          {PHASES.map((phase, idx) => {
            const isActive = activeStep === idx;
            const isDone = idx < activeStep;
            return (
              <button
                key={phase.step}
                type="button"
                onClick={() => {
                  setActiveStep(idx);
                  setIsPaused(true);
                }}
                onMouseEnter={() => setActiveStep(idx)}
                style={{ transitionDelay: visible ? `${idx * 65}ms` : '0ms' }}
                className={`group flex flex-col items-center text-center gap-2 p-3 rounded-xl border transition-all duration-300 cursor-pointer ${
                  isActive
                    ? `bg-white -translate-y-1 shadow-md ring-2 ${phase.activeRing}`
                    : isDone
                    ? 'bg-slate-50/70 border-slate-200 hover:bg-white hover:-translate-y-0.5'
                    : 'bg-slate-50/50 border-slate-200/70 hover:bg-white hover:-translate-y-0.5'
                } ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
              >
                <span
                  className={`relative w-9 h-9 rounded-full inline-flex items-center justify-center border transition-all duration-300 ${
                    isActive
                      ? `${phase.activeBg} scale-110 shadow-sm`
                      : isDone
                      ? 'bg-blue-50 text-blue-600 border-blue-200'
                      : 'bg-white text-slate-500 border-slate-200 group-hover:text-blue-600 group-hover:border-blue-200'
                  }`}
                >
                  {isActive && (
                    <span className="absolute inset-0 rounded-full animate-ping opacity-25 bg-current" />
                  )}
                  <span className="relative z-10">{phase.icon}</span>
                </span>
                <div className="space-y-0.5">
                  <div className={`text-[10px] font-mono font-bold ${isActive ? phase.accentText : 'text-slate-400'}`}>
                    BƯỚC {phase.step}
                  </div>
                  <div className={`text-xs font-semibold leading-tight ${isActive ? 'text-slate-900' : 'text-slate-600'}`}>
                    {phase.shortTitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tầng 2: Khung Spotlight chi tiết + Mô phỏng live dark-HUD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 md:p-5 rounded-xl bg-slate-50/90 border border-slate-200/80">
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${current.actorTone}`}>
                {current.actor}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Giai đoạn {current.step} trong quy trình 7 bước
              </span>
            </div>

            <h3 className="text-base font-bold text-slate-900">{current.title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{current.desc}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {current.outputs.map((out, i) => (
                <div
                  key={i}
                  className="px-3 py-2 rounded-lg bg-white border border-slate-200/80 text-[11px] text-slate-700 font-medium flex items-start gap-1.5"
                >
                  <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${current.accentText}`} />
                  <span>{out}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
            <button
              type="button"
              onClick={() => {
                setActiveStep((prev) => (prev - 1 + PHASES.length) % PHASES.length);
                setIsPaused(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Bước trước</span>
            </button>

            <div className="flex items-center gap-1.5">
              {PHASES.map((p, i) => (
                <button
                  key={p.step}
                  type="button"
                  aria-label={`Chuyển đến bước ${p.step}`}
                  onClick={() => {
                    setActiveStep(i);
                    setIsPaused(true);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    i === activeStep ? 'w-6 bg-blue-600' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveStep((prev) => (prev + 1) % PHASES.length);
                setIsPaused(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
            >
              <span>Bước tiếp</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <StepLiveHud stepIdx={activeStep} />
        </div>
      </div>
    </section>
  );
};
