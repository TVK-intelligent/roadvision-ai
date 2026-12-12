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
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';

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

  const [activeTab, setActiveTab] = useState<'PENDING' | 'HISTORY'>('PENDING');
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submittingId, setSubmittingId] = useState<number | null>(null);

  // Form trạng thái đánh giá cho từng incident ID
  const [ratings, setRatings] = useState<Record<number, number>>({});
  const [comments, setComments] = useState<Record<number, string>>({});
  const [hoverRating, setHoverRating] = useState<Record<number, number>>({});

  const fetchIncidents = async () => {
    setLoading(true);
    try {
      const raw = await incidentApi.fetchAllMyReports();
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
    return incidents.filter(
      (inc) => (inc.status === 'RESOLVED' || inc.status === 'CLOSED') && !inc.feedback
    );
  }, [incidents]);

  // 2. Danh sách sự cố đã đánh giá (đã có phản hồi từ người dân)
  const evaluatedIncidents = useMemo(() => {
    return incidents.filter((inc) => Boolean(inc.feedback));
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

  // Gửi đánh giá & đóng hồ sơ (hoặc gửi đánh giá cho hồ sơ đã CLOSED qua bước nghiệm thu)
  const handleSubmitEvaluation = async (incident: Incident) => {
    const rating = ratings[incident.id] || 5;
    const comment = comments[incident.id] || '';

    setSubmittingId(incident.id);
    try {
      if (incident.status === 'CLOSED') {
        await incidentApi.submitFeedback(incident.id, {
          rating,
          comments: comment,
        });
      } else {
        await incidentApi.closeIncident(incident.id, {
          rating,
          comments: comment,
        });
      }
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
        `Đã gửi phản hồi chưa đạt. Đội ngũ quản lý sẽ kiểm tra và yêu cầu xử lý lại cho bạn.`,
        'Đã gửi phản hồi'
      );
      fetchIncidents();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi khiếu nại lúc này'), 'Thông báo');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Header đồng bộ */}
      <PageHeader
        eyebrow="Đánh giá chất lượng sửa chữa"
        eyebrowIcon={<MessageSquareHeart className="w-4 h-4 text-sky-600" />}
        eyebrowClassName="text-sky-700"
        title="Đánh giá & Góp ý"
        description="Đánh giá của bạn giúp đội kỹ thuật biết chỗ đường đã sửa có đạt hay chưa và cải thiện chất lượng phục vụ tốt hơn."
        rightContent={
          <button
            type="button"
            onClick={fetchIncidents}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-200 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            <span>Cập nhật</span>
          </button>
        }
      />

      {/* 2. Dải 4 chỉ số thống kê */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          label="Tổng số phản ánh"
          value={incidents.length}
          icon={<MessageSquare className="w-5 h-5" />}
          iconWrapperClassName="bg-slate-100 text-slate-600"
        />
        <StatCard
          label="Chờ đánh giá"
          value={pendingIncidents.length}
          icon={<Clock className="w-5 h-5" />}
          iconWrapperClassName="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Đã đánh giá"
          value={evaluatedIncidents.length}
          icon={<CheckCircle2 className="w-5 h-5" />}
          iconWrapperClassName="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Mức hài lòng trung bình"
          value={`${avgRating}/5.0`}
          icon={<Star className="w-5 h-5 fill-amber-500 text-amber-500" />}
          iconWrapperClassName="bg-sky-50 text-sky-600"
        />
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
          <span>Chờ đánh giá ({pendingIncidents.length})</span>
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
          <span>Đã đánh giá ({evaluatedIncidents.length})</span>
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
              <h3 className="text-base font-bold text-slate-800">Hiện chưa có phản ánh nào cần đánh giá</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1.5 leading-relaxed">
                Các phản ánh của bạn đều đã được đánh giá hoặc đang trong quá trình sửa chữa. Cảm ơn bạn đã đồng hành!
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
                      <span>Xem chi tiết</span>
                    </Link>
                  </div>

                  {/* Ảnh đối chiếu Trước / Sau */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Ảnh Trước */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span className="text-rose-600 font-bold">1. Ảnh trước khi sửa (Bạn gửi):</span>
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
                        <span className="text-emerald-600 font-bold">2. Ảnh sau khi sửa (Đội thi công gửi):</span>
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
                            <span>Đã hoàn thành sửa chữa</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Ghi chú thi công từ kỹ thuật viên */}
                  {incident.resolution?.notes && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-1">
                      <span className="font-bold text-slate-800">Ghi chú của kỹ thuật viên:</span>
                      <p className="italic text-slate-600">"{incident.resolution.notes}"</p>
                    </div>
                  )}

                  {/* Khu vực đánh giá & chấm sao */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          Bạn thấy chỗ đường được sửa thế nào?
                        </h4>
                        <p className="text-xs text-slate-500">
                          Chạm vào số sao để đánh giá từ 1 sao (Chưa tốt) đến 5 sao (Rất hài lòng).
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
                        Báo chưa đạt, cần sửa lại
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSubmitEvaluation(incident)}
                        disabled={submittingId === incident.id}
                        className="w-full sm:w-auto px-5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-md shadow-blue-500/30 transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Xác nhận hài lòng & Gửi đánh giá</span>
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
                Sau khi sự cố được sửa xong và bạn gửi đánh giá, các nhận xét của bạn sẽ lưu lại tại đây.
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
                    <span>Xem chi tiết</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
