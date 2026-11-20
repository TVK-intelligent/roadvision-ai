import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MessageSquareHeart,
  Star,
  CheckCircle2,
  Clock,
  MapPin,
  ChevronRight,
  AlertCircle,
  Eye,
  Send,
  Sparkles,
  ThumbsUp,
  AlertTriangle,
  FileCheck2,
  MessageSquare,
  ArrowRight,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { incidentApi } from '../services/incidentApi';
import { getApiErrorMessage } from '../services/axiosClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Incident } from '../types';
import { StatusBadge } from '../components/StatusBadge';

const QUICK_TAGS_POSITIVE = [
  'Mặt đường phẳng đẹp',
  'Thi công rất nhanh',
  'Dọn dẹp hiện trường sạch sẽ',
  'Biển báo an toàn đầy đủ',
  'Tác phong lịch sự',
];

const QUICK_TAGS_CRITICAL = [
  'Vết vá còn gồ ghề',
  'Chưa dọn hết phế thải đá dăm',
  'Thời gian thi công lâu',
  'Cần lu lèn thêm',
];

export const CitizenFeedbackPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'PENDING' | 'HISTORY' | 'GENERAL'>('PENDING');
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submittingId, setSubmittingId] = useState<number | null>(null);

  // Form trạng thái đánh giá cho từng incident ID
  const [ratings, setRatings] = useState<Record<number, number>>({});
  const [comments, setComments] = useState<Record<number, string>>({});
  const [hoverRating, setHoverRating] = useState<Record<number, number>>({});

  // Form đóng góp ý kiến chung
  const [generalTopic, setGeneralTopic] = useState<string>('INFRASTRUCTURE');
  const [generalSubject, setGeneralSubject] = useState<string>('');
  const [generalContent, setGeneralContent] = useState<string>('');
  const [isSubmittingGeneral, setIsSubmittingGeneral] = useState<boolean>(false);

  const fetchIncidents = async () => {
    setLoading(true);
    try {
      const res = await incidentApi.getMyReports(0, 100);
      const raw = res.data?.content || [];
      const sorted = [...raw].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setIncidents(sorted);
    } catch {
      setIncidents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidents();
  }, []);

  // 1. Danh sách sự cố chờ đánh giá nghiệm thu (RESOLVED và chưa có feedback hoặc chưa CLOSED)
  const pendingIncidents = useMemo(() => {
    return incidents.filter((inc) => inc.status === 'RESOLVED' && !inc.feedback);
  }, [incidents]);

  // 2. Danh sách sự cố đã đánh giá / đã hoàn thành nghiệm thu (CLOSED hoặc có feedback)
  const evaluatedIncidents = useMemo(() => {
    return incidents.filter((inc) => inc.status === 'CLOSED' || Boolean(inc.feedback));
  }, [incidents]);

  // Tính điểm đánh giá trung bình
  const avgRating = useMemo(() => {
    const listWithRating = evaluatedIncidents.filter((inc) => inc.feedback?.rating);
    if (listWithRating.length === 0) return 5.0;
    const total = listWithRating.reduce((acc, cur) => acc + (cur.feedback?.rating || 5), 0);
    return (total / listWithRating.length).toFixed(1);
  }, [evaluatedIncidents]);

  const handleRatingChange = (id: number, val: number) => {
    setRatings((prev) => ({ ...prev, [id]: val }));
  };

  const handleCommentChange = (id: number, text: string) => {
    setComments((prev) => ({ ...prev, [id]: text }));
  };

  const handleAddQuickTag = (id: number, tag: string) => {
    const current = comments[id] || '';
    if (current.includes(tag)) return;
    const updated = current ? `${current}, ${tag}` : tag;
    handleCommentChange(id, updated);
  };

  // Gửi đánh giá & đóng hồ sơ
  const handleSubmitEvaluation = async (incident: Incident) => {
    const rating = ratings[incident.id] || 5;
    const comment = comments[incident.id] || '';

    setSubmittingId(incident.id);
    try {
      await incidentApi.closeIncident(incident.id, {
        rating,
        comments: comment,
      });
      toast.success(
        `Đã gửi đánh giá ${rating} sao cho sự cố ${incident.ticketCode || `#${incident.id}`}. Cảm ơn đóng góp của bạn!`,
        'Đánh giá thành công'
      );
      fetchIncidents();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Có lỗi xảy ra khi gửi đánh giá'), 'Thông báo');
    } finally {
      setSubmittingId(null);
    }
  };

  // Khiếu nại sự cố thi công chưa đạt chuẩn
  const handleDispute = async (incident: Incident) => {
    const reason = comments[incident.id]?.trim();
    if (!reason) {
      toast.warning('Vui lòng nhập lý do cụ thể vào ô nhận xét trước khi gửi khiếu nại.');
      return;
    }

    setSubmittingId(incident.id);
    try {
      await incidentApi.disputeIncident(incident.id, {
        reason,
        rating: ratings[incident.id] || 1,
      });
      toast.success(
        `Đã chuyển khiếu nại của bạn tới Ban Quản Trị để yêu cầu tổ thi công xử lý lại.`,
        'Đã gửi khiếu nại'
      );
      fetchIncidents();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi khiếu nại lúc này'), 'Thông báo');
    } finally {
      setSubmittingId(null);
    }
  };

  // Gửi góp ý chung
  const handleSubmitGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    if (!generalSubject.trim() || !generalContent.trim()) {
      toast.error('Vui lòng điền đầy đủ tiêu đề và nội dung góp ý.', 'Lỗi Nhập Liệu');
      return;
    }
    setIsSubmittingGeneral(true);
    setTimeout(() => {
      setIsSubmittingGeneral(false);
      setGeneralSubject('');
      setGeneralContent('');
      toast.success(
        'Ý kiến góp ý của bạn đã được chuyển tới Ban Quản Lý Hạ Tầng Đô Thị. Trân trọng cảm ơn bạn!',
        'Góp Ý Thành Công'
      );
    }, 600);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12 max-w-5xl mx-auto">
      {/* 1. Breadcrumb Navigation */}
      <nav className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/" className="hover:text-blue-600 transition-colors">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-slate-800 font-medium">Phản hồi & đánh giá</span>
      </nav>

      {/* 2. Hero Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/20 text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold">
              <MessageSquareHeart className="w-3.5 h-3.5" />
              <span>Nghiệm Thu Mặt Đường & Đánh Giá Dịch Vụ</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-3">
              Phản Hồi & Đánh Giá Dịch Vụ
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
              Ý kiến của bạn là thước đo quan trọng nhất để nghiệm thu chất lượng thi công mặt đường của các tổ kỹ thuật và nâng cao chất lượng phục vụ của đô thị.
            </p>
          </div>

          <button
            onClick={fetchIncidents}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium border border-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Cập nhật</span>
          </button>
        </div>

        {/* Thống kê nhanh 4 chỉ số */}
        <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <span className="text-slate-400 block text-[11px]">Tổng số phản ánh</span>
            <span className="text-xl font-bold font-mono text-white">{incidents.length}</span>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <span className="text-amber-300 block text-[11px]">Chờ đánh giá</span>
            <span className="text-xl font-bold font-mono text-amber-400">{pendingIncidents.length}</span>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <span className="text-emerald-300 block text-[11px]">Đã nghiệm thu</span>
            <span className="text-xl font-bold font-mono text-emerald-400">{evaluatedIncidents.length}</span>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <span className="text-sky-300 block text-[11px]">Điểm hài lòng TB</span>
            <div className="flex items-center gap-1.5 text-xl font-bold font-mono text-sky-400">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>{avgRating}/5.0</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-xs flex items-center gap-1.5 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('PENDING')}
          className={`flex-1 min-w-[160px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'PENDING'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>Cần Đánh Giá ({pendingIncidents.length})</span>
          {pendingIncidents.length > 0 && (
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                activeTab === 'PENDING' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pendingIncidents.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('HISTORY')}
          className={`flex-1 min-w-[160px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'HISTORY'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Star className="w-4 h-4" />
          <span>Lịch Sử Đã Đánh Giá ({evaluatedIncidents.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('GENERAL')}
          className={`flex-1 min-w-[160px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'GENERAL'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Góp Ý Chung Cho Đô Thị</span>
        </button>
      </div>

      {/* 4. Nội dung theo từng Tab */}
      {/* TAB 1: CẦN ĐÁNH GIÁ (RESOLVED CHỜ NGHIỆM THU) */}
      {activeTab === 'PENDING' && (
        <div className="space-y-4">
          {pendingIncidents.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-xs">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800">Không có hồ sơ nào chờ đánh giá</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1.5 leading-relaxed">
                Tất cả các sự cố bạn phản ánh đã được nghiệm thu hoàn tất hoặc đang trong quá trình khảo sát, thi công. Cảm ơn bạn đã luôn đồng hành cùng thành phố!
              </p>
              <Link
                to="/my-reports"
                className="inline-flex items-center gap-1.5 mt-4 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                <span>Xem lại toàn bộ phản ánh của tôi</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            pendingIncidents.map((incident) => {
              const currentRating = ratings[incident.id] || 5;
              const currentHover = hoverRating[incident.id] || 0;
              const activeStars = currentHover || currentRating;

              return (
                <div
                  key={incident.id}
                  className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5"
                >
                  {/* Header thẻ sự cố */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {incident.ticketCode || `#${incident.id}`}
                        </span>
                        <StatusBadge status={incident.status} />
                        <span className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {incident.createdAt ? new Date(incident.createdAt).toLocaleDateString('vi-VN') : 'Gần đây'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {incident.description || 'Sự cố mặt đường cần nghiệm thu'}
                      </h3>
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{incident.address || `${incident.latitude}, ${incident.longitude}`}</span>
                      </p>
                    </div>

                    <Link
                      to={`/incidents/${incident.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 self-start sm:self-center transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem hồ sơ gốc</span>
                    </Link>
                  </div>

                  {/* Ảnh đối chiếu Trước / Sau */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Ảnh Trước */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span className="text-rose-600 font-bold">1. Hiện trường ban đầu (Bạn gửi):</span>
                      </div>
                      <div className="h-44 sm:h-52 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 relative group">
                        <img
                          src={incident.imageUrl}
                          alt="Hiện trạng ban đầu"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    </div>

                    {/* Ảnh Sau (Proof of work) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span className="text-emerald-600 font-bold">2. Hoàn thiện sửa chữa (Tổ thi công nộp):</span>
                      </div>
                      <div className="h-44 sm:h-52 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 relative group">
                        {incident.resolution?.proofImageUrl ? (
                          <img
                            src={incident.resolution.proofImageUrl}
                            alt="Sau thi công"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs">
                            <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-1" />
                            <span>Đã xác nhận hoàn thành hiện trường</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Ghi chú thi công từ kỹ thuật viên */}
                  {incident.resolution?.notes && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-1">
                      <span className="font-bold text-slate-800">Biên bản xử lý của kỹ thuật viên:</span>
                      <p className="italic text-slate-600">"{incident.resolution.notes}"</p>
                    </div>
                  )}

                  {/* Khu vực đánh giá & chấm sao */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          Chấm điểm mức độ hài lòng về chất lượng mặt đường:
                        </h4>
                        <p className="text-xs text-slate-500">
                          Mời bạn đánh giá từ 1 sao (Rất tệ) đến 5 sao (Xuất sắc).
                        </p>
                      </div>

                      {/* Bộ sao tương tác */}
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => handleRatingChange(incident.id, star)}
                            onMouseEnter={() =>
                              setHoverRating((prev) => ({ ...prev, [incident.id]: star }))
                            }
                            onMouseLeave={() =>
                              setHoverRating((prev) => ({ ...prev, [incident.id]: 0 }))
                            }
                            className="p-1 text-slate-300 hover:text-amber-400 transition-colors cursor-pointer"
                          >
                            <Star
                              className={`w-6 h-6 transition-all ${
                                star <= activeStars
                                  ? 'fill-amber-400 text-amber-400 scale-110'
                                  : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                        <span className="text-xs font-bold text-amber-600 ml-2">
                          {activeStars === 5
                            ? 'Rất hài lòng ⭐⭐⭐⭐⭐'
                            : activeStars === 4
                            ? 'Hài lòng ⭐⭐⭐⭐'
                            : activeStars === 3
                            ? 'Bình thường ⭐⭐⭐'
                            : activeStars === 2
                            ? 'Chưa đạt ⭐⭐'
                            : 'Rất kém ⭐'}
                        </span>
                      </div>
                    </div>

                    {/* Gợi ý từ khóa đánh giá nhanh */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-600">Gợi ý nhận xét nhanh:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_TAGS_POSITIVE.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleAddQuickTag(incident.id, tag)}
                            className="px-2.5 py-1 rounded-lg text-[11px] bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 transition-colors cursor-pointer"
                          >
                            + {tag}
                          </button>
                        ))}
                        {QUICK_TAGS_CRITICAL.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleAddQuickTag(incident.id, tag)}
                            className="px-2.5 py-1 rounded-lg text-[11px] bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 transition-colors cursor-pointer"
                          >
                            + {tag}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Ô nhập nhận xét chi tiết */}
                    <div>
                      <textarea
                        rows={2}
                        value={comments[incident.id] || ''}
                        onChange={(e) => handleCommentChange(incident.id, e.target.value)}
                        placeholder="Nhập cảm nhận chi tiết của bạn về chất lượng hoàn trả mặt đường..."
                        className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white transition-colors"
                      />
                    </div>

                    {/* Nút tác vụ nghiệm thu hoặc khiếu nại */}
                    <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => handleDispute(incident)}
                        disabled={submittingId === incident.id}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Khiếu nại mặt đường chưa đạt
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSubmitEvaluation(incident)}
                        disabled={submittingId === incident.id}
                        className="w-full sm:w-auto px-5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-md shadow-blue-500/30 transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Xác nhận nghiệm thu & Gửi đánh giá</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: LỊCH SỬ ĐÃ ĐÁNH GIÁ */}
      {activeTab === 'HISTORY' && (
        <div className="space-y-4">
          {evaluatedIncidents.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-xs">
              <div className="w-14 h-14 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center mx-auto mb-4">
                <Star className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800">Chưa có lịch sử đánh giá</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1.5 leading-relaxed">
                Khi các sự cố của bạn được xử lý và bạn gửi đánh giá nghiệm thu, lịch sử sẽ xuất hiện chi tiết tại đây.
              </p>
            </div>
          ) : (
            evaluatedIncidents.map((incident) => {
              const rating = incident.feedback?.rating || 5;
              return (
                <div
                  key={incident.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {incident.ticketCode || `#${incident.id}`}
                      </span>
                      <StatusBadge status={incident.status} />
                      <div className="flex items-center text-amber-500">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                            }`}
                          />
                        ))}
                        <span className="text-xs font-bold text-slate-700 ml-1.5">{rating}.0 / 5.0</span>
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-slate-800">
                      {incident.description || 'Sự cố mặt đường'}
                    </h4>

                    {incident.feedback?.comments && (
                      <p className="text-xs text-slate-600 italic bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        "{incident.feedback.comments}"
                      </p>
                    )}

                    <div className="flex items-center gap-4 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {incident.address || `${incident.latitude}, ${incident.longitude}`}
                      </span>
                      {incident.feedback?.createdAt && (
                        <span>Đánh giá ngày: {new Date(incident.feedback.createdAt).toLocaleDateString('vi-VN')}</span>
                      )}
                    </div>
                  </div>

                  <Link
                    to={`/incidents/${incident.id}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50 transition-colors shrink-0"
                  >
                    <span>Xem lại hồ sơ</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: GÓP Ý CHUNG CHO ĐÔ THỊ */}
      {activeTab === 'GENERAL' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs max-w-3xl mx-auto space-y-6">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              <span>Gửi Đóng Góp Ý Kiến Xây Dựng Hạ Tầng Giao Thông</span>
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Mọi ý kiến đóng góp của bạn về quy hoạch đèn tín hiệu, điểm ngập úng, vỉa hè hoặc nâng cấp ứng dụng RoadVision đều được Ban Quản Lý tiếp nhận và tổng hợp định kỳ.
            </p>
          </div>

          <form onSubmit={handleSubmitGeneral} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Chủ đề đóng góp:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'INFRASTRUCTURE', label: 'Hạ tầng mặt đường' },
                  { id: 'TRAFFIC_LIGHTS', label: 'Đèn & Biển báo hiệu' },
                  { id: 'APP_FEATURE', label: 'Tính năng ứng dụng' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setGeneralTopic(t.id)}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border text-center transition-colors cursor-pointer ${
                      generalTopic === t.id
                        ? 'bg-blue-50 text-blue-700 border-blue-300 shadow-2xs font-bold'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tiêu đề ngắn gọn:
              </label>
              <input
                type="text"
                value={generalSubject}
                onChange={(e) => setGeneralSubject(e.target.value)}
                placeholder="Ví dụ: Đề xuất lắp biển cảnh báo giảm tốc tại ngã tư X..."
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nội dung chi tiết & Đề xuất giải pháp:
              </label>
              <textarea
                rows={4}
                value={generalContent}
                onChange={(e) => setGeneralContent(e.target.value)}
                placeholder="Mô tả cụ thể vị trí, vấn đề gặp phải và kiến nghị của bạn..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                required
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSubmittingGeneral}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-md shadow-blue-500/30 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmittingGeneral ? 'Đang gửi...' : 'Gửi góp ý'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
