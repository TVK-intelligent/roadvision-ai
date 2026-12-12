import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { incidentApi } from '../services/incidentApi';
import { getApiErrorMessage } from '../services/axiosClient';
import { Category, Incident, Severity } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Pagination } from '../components/Pagination';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/Toast';
import {
  PlusCircle,
  Clock,
  MapPin,
  Eye,
  FileText,
  AlertCircle,
  Star,
  Award,
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
  Pencil,
  Undo2,
  X,
  History,
  Loader2,
} from 'lucide-react';

const getReputationTier = (score: number) => {
  if (score >= 800) {
    return {
      tier: 'Hạng Vàng',
      title: 'Hiệp sĩ giao thông',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
      barClass: 'bg-gradient-to-r from-amber-400 to-amber-500',
      description: 'Phản ánh của bạn rất chính xác, luôn được ưu tiên kiểm tra và xử lý sớm.',
    };
  }
  if (score >= 600) {
    return {
      tier: 'Hạng Bạc',
      title: 'Đôi mắt đô thị',
      badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
      barClass: 'bg-gradient-to-r from-sky-400 to-blue-500',
      description: 'Cảm ơn bạn đã đóng góp tích cực, giúp phát hiện nhiều điểm đường hỏng kịp thời.',
    };
  }
  if (score >= 400) {
    return {
      tier: 'Hạng Đồng',
      title: 'Thành viên tích cực',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
      barClass: 'bg-gradient-to-r from-slate-400 to-slate-500',
      description: 'Bạn đang hoạt động rất tốt. Hãy tiếp tục gửi các phản ánh đúng thực tế để lên hạng nhé.',
    };
  }
  if (score >= 100) {
    return {
      tier: 'Tiêu chuẩn',
      title: 'Thành viên tiêu chuẩn',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      barClass: 'bg-gradient-to-r from-emerald-400 to-emerald-500',
      description: 'Tài khoản đã xác thực. Bạn có thể gửi phản ánh sự cố trên mọi tuyến đường.',
    };
  }
  return {
    tier: 'Cần lưu ý',
    title: 'Điểm uy tín hạn chế',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    barClass: 'bg-gradient-to-r from-rose-400 to-rose-500',
    description: 'Tài khoản từng có phản ánh chưa khớp thực tế. Bạn nhớ chụp ảnh rõ ràng và đúng vị trí nhé.',
  };
};

export const MyReportsPage: React.FC = () => {
  const { user, refreshUserProfile } = useAuth();
  const toast = useToast();
  const [reports, setReports] = useState<Incident[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Phân trang
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(6);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);

  // Modal chỉnh sửa / rút phản ánh khi còn PENDING
  const [editingReport, setEditingReport] = useState<Incident | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editDescription, setEditDescription] = useState<string>('');
  const [editAddress, setEditAddress] = useState<string>('');
  const [editCategory, setEditCategory] = useState<Category>('POTHOLE');
  const [editSeverity, setEditSeverity] = useState<Severity>('MEDIUM');
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  const [withdrawingReport, setWithdrawingReport] = useState<Incident | null>(null);
  const [isWithdrawing, setIsWithdrawing] = useState<boolean>(false);
  const [isLedgerOpen, setIsLedgerOpen] = useState<boolean>(false);
  const [ledgerItems, setLedgerItems] = useState<
    Array<{
      id: number;
      points: number;
      balanceAfter: number;
      transactionType: string;
      reason: string;
      createdAt: string;
    }>
  >([]);
  const [loadingLedger, setLoadingLedger] = useState<boolean>(false);

  const openReputationLedger = async () => {
    setIsLedgerOpen(true);
    setLoadingLedger(true);
    try {
      const res = await incidentApi.getMyReputationTransactions();
      setLedgerItems(Array.isArray(res.data) ? res.data : []);
    } catch {
      setLedgerItems([]);
    } finally {
      setLoadingLedger(false);
    }
  };

  const reputationScore = user?.reputationScore ?? 50;
  const tierInfo = getReputationTier(reputationScore);

  const fetchReports = (targetPage = page, targetSize = pageSize) => {
    setLoading(true);
    incidentApi
      .getMyReports(targetPage, targetSize)
      .then((res) => {
        setReports(res.data?.content || []);
        setTotalPages(res.data?.totalPages || 0);
        setTotalElements(res.data?.totalElements || 0);
      })
      .catch(() => {
        setReports([]);
        setTotalPages(0);
        setTotalElements(0);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchReports(page, pageSize);
    refreshUserProfile();
  }, [page, pageSize]);

  const handleOpenEdit = (item: Incident) => {
    setEditingReport(item);
    setEditTitle(item.title || '');
    setEditDescription(item.description || '');
    setEditAddress(item.address || '');
    setEditCategory((item.category || 'POTHOLE') as Category);
    setEditSeverity((item.severity || 'MEDIUM') as Severity);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    if (!editTitle.trim()) {
      toast.warning('Vui lòng nhập tiêu đề phản ánh.', 'Thiếu thông tin');
      return;
    }
    setIsSavingEdit(true);
    try {
      await incidentApi.updateCitizenIncident(editingReport.id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        address: editAddress.trim(),
        category: editCategory,
        severity: editSeverity,
      });
      toast.success('Đã cập nhật phản ánh thành công!', 'Cập nhật thành công');
      setEditingReport(null);
      fetchReports(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể cập nhật phản ánh'), 'Thông báo');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawingReport) return;
    setIsWithdrawing(true);
    try {
      await incidentApi.withdrawCitizenIncident(withdrawingReport.id);
      toast.info(`Đã rút lại phản ánh ${withdrawingReport.ticketCode}.`, 'Đã rút phản ánh');
      setWithdrawingReport(null);
      fetchReports(page, pageSize);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Không thể thu hồi phản ánh'), 'Thông báo');
    } finally {
      setIsWithdrawing(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Banner đồng bộ */}
      <PageHeader
        eyebrow="Phản ánh của bạn"
        eyebrowIcon={<FileText className="w-4 h-4 text-blue-600" />}
        eyebrowClassName="text-blue-700"
        title="Phản ánh của tôi"
        description="Theo dõi tiến độ xử lý và xem hình ảnh trước – sau khi đội kỹ thuật sửa chữa xong."
        rightContent={
          <Link
            to="/report"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-colors shadow-xs"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Gửi phản ánh mới</span>
          </Link>
        }
      />

      {/* Thẻ Điểm Uy Tín Công Dân & Gamification */}
      <div className="bg-gradient-to-br from-amber-50/70 via-white to-sky-50/50 p-5 rounded-xl border border-amber-200/80 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Cột trái: Điểm số & Xếp hạng */}
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-500 text-white flex items-center justify-center shadow-md shadow-amber-200 shrink-0">
              <Star className="w-7 h-7 fill-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-amber-900 uppercase tracking-wide">Điểm uy tín của bạn</span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold border ${tierInfo.badgeClass}`}>
                  <Award className="w-3.5 h-3.5" />
                  {tierInfo.tier} — {tierInfo.title}
                </span>
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-black text-slate-900 font-mono">{reputationScore}</span>
                <span className="text-sm font-semibold text-slate-400">/ 1.000 điểm</span>
              </div>
              <p className="text-xs text-slate-600 mt-1 max-w-xl">
                {tierInfo.description}
              </p>
            </div>
          </div>

          {/* Cột giữa: Thanh tiến trình */}
          <div className="lg:w-72 flex flex-col gap-1.5 justify-center">
            <div className="flex justify-between items-center text-xs font-medium text-slate-600">
              <span>Tiến độ nâng hạng</span>
              <span className="font-bold text-amber-700">{Math.round(Math.min(100, (reputationScore / 1000) * 100))}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-200/80 rounded-full overflow-hidden p-0.5">
              <div
                className={`h-full rounded-full transition-all duration-500 ${tierInfo.barClass}`}
                style={{ width: `${Math.min(100, Math.max(3, (reputationScore / 1000) * 100))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>0 (Hạn chế)</span>
              <span>500 (Tích cực)</span>
              <span>1.000 (Hiệp sĩ)</span>
            </div>
            <button
              type="button"
              onClick={openReputationLedger}
              className="mt-1.5 self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
            >
              <History className="w-3.5 h-3.5" />
              <span>Xem lịch sử cộng / trừ điểm</span>
            </button>
          </div>

          {/* Cột phải: Quy tắc cộng/trừ điểm */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2 text-xs bg-white/80 p-3 rounded-lg border border-amber-100">
            <div className="flex items-center gap-2 text-slate-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Sự cố được sửa xong:</span>
              <span className="font-bold text-emerald-600 ml-auto">+100đ ⭐</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <span className="w-2 h-2 rounded-full bg-blue-500"></span>
              <span>Phản ánh được duyệt:</span>
              <span className="font-bold text-blue-600 ml-auto">+50đ 🔍</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
              <span>Thông tin sai sự thật / spam:</span>
              <span className="font-bold text-rose-600 ml-auto">-100đ ⚠️</span>
            </div>
          </div>
        </div>
      </div>

      {/* Danh sách Thẻ Sự Cố */}
      {loading ? (
        <div className="py-16 text-center text-slate-500 bg-white rounded-lg border border-slate-200">
          <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-blue-600 border-t-transparent mb-2"></div>
          <div className="text-xs">Đang tải lịch sử phản ánh của bạn...</div>
        </div>
      ) : reports.length === 0 ? (
        <div className="py-16 px-4 text-center bg-white rounded-lg border border-slate-200 flex flex-col items-center gap-3">
          <AlertCircle className="w-8 h-8 text-slate-400" />
          <h3 className="font-semibold text-sm text-slate-900">Bạn chưa có phản ánh sự cố nào</h3>
          <p className="text-xs text-slate-500 max-w-sm">
            Khi bạn gửi thông tin hiện trường mặt đường hư hỏng, tiến độ xử lý sẽ được cập nhật chi tiết tại đây.
          </p>
          <Link
            to="/report"
            className="mt-1 px-3.5 py-2 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors shadow-xs"
          >
            Gửi phản ánh đầu tiên
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reports.map((item) => {
              const isDone = item.status === 'CLOSED' || item.status === 'RESOLVED';
              const isReworking = item.status === 'REWORK_REQUIRED';

              return (
                <div
                  key={item.id}
                  className={`p-5 rounded-lg border shadow-xs flex flex-col justify-between gap-4 transition-colors ${
                    isDone
                      ? 'bg-gradient-to-b from-emerald-50/20 via-white to-white border-emerald-300/80 hover:border-emerald-400'
                      : isReworking
                      ? 'bg-rose-50/20 border-rose-200 hover:border-rose-300'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex gap-4">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-20 h-20 rounded-md object-cover shrink-0 border border-slate-200"
                    />
                    <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-blue-700">{item.ticketCode}</span>
                        <StatusBadge status={item.status} />
                        {isDone && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Đã sửa xong
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold text-sm text-slate-900 line-clamp-1">{item.title}</h3>
                      <div className="flex items-center gap-1 text-xs text-slate-500 line-clamp-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        <span>{item.address || `${item.latitude?.toFixed(4)}, ${item.longitude?.toFixed(4)}`}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-500 flex-wrap gap-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {item.createdAt ? new Date(item.createdAt).toLocaleDateString('vi-VN') : 'Vừa xong'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {(item.status === 'SUBMITTED' || item.status === 'AI_ANALYZED') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors text-[11px]"
                            title="Chỉnh sửa thông tin trước khi được tiếp nhận"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setWithdrawingReport(item)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-medium transition-colors text-[11px]"
                            title="Rút lại phản ánh này"
                          >
                            <Undo2 className="w-3 h-3" />
                            <span>Rút phản ánh</span>
                          </button>
                        </>
                      )}
                      <Link
                        to={`/incidents/${item.id}`}
                        className={`inline-flex items-center gap-1.5 font-medium transition-colors text-xs ${
                          isDone ? 'text-emerald-700 hover:text-emerald-800' : 'text-blue-600 hover:text-blue-700'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem chi tiết</span>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Phân trang */}
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalElements={totalElements}
            pageSize={pageSize}
            onPageChange={(newPage) => setPage(newPage)}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(0);
            }}
          />
        </>
      )}

      {/* Modal Chỉnh sửa phản ánh PENDING */}
      {editingReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                <Pencil className="w-4 h-4 text-blue-600" />
                <span>Chỉnh sửa phản ánh {editingReport.ticketCode}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingReport(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-5 flex flex-col gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tiêu đề phản ánh *</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Loại hư hỏng</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as Category)}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-slate-900"
                  >
                    <option value="POTHOLE">Ổ gà / Sụt lún</option>
                    <option value="ROAD_CRACK">Vết nứt mặt đường</option>
                    <option value="ROAD_OBSTACLE">Chướng ngại vật</option>
                    <option value="ROAD_FLOODING">Điểm ngập úng</option>
                    <option value="COMPLEX_DAMAGE">Hư hỏng phức hợp</option>
                    <option value="OTHER">Khác</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mức độ nghiêm trọng</label>
                  <select
                    value={editSeverity}
                    onChange={(e) => setEditSeverity(e.target.value as Severity)}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-slate-900"
                  >
                    <option value="CRITICAL">Khẩn cấp</option>
                    <option value="HIGH">Nghiêm trọng</option>
                    <option value="MEDIUM">Trung bình</option>
                    <option value="LOW">Mức độ nhẹ</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Địa chỉ hiện trường</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 text-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mô tả chi tiết</label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-4 py-1.5 rounded-md bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSavingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Xác nhận thu hồi phản ánh PENDING */}
      {withdrawingReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-xl border border-slate-200 shadow-2xl p-5 flex flex-col gap-3 text-xs animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-2 text-rose-700 font-semibold text-sm">
              <Undo2 className="w-4 h-4" />
              <span>Rút lại phản ánh {withdrawingReport.ticketCode}?</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Phản ánh <strong>{withdrawingReport.title}</strong> sẽ được hủy vì chưa chuyển cho đội xử lý. Việc rút lại này hoàn toàn không ảnh hưởng đến điểm uy tín của bạn.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setWithdrawingReport(null)}
                className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50"
              >
                Giữ lại
              </button>
              <button
                type="button"
                disabled={isWithdrawing}
                onClick={handleConfirmWithdraw}
                className="px-4 py-1.5 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-700 disabled:opacity-50"
              >
                {isWithdrawing ? 'Đang xử lý...' : 'Đồng ý rút lại'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Lịch sử biến động điểm uy tín (Sổ cái công dân) */}
      {isLedgerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Lịch sử biến động điểm uy tín</h3>
                  <p className="text-[11px] text-slate-500">
                    Điểm hiện tại: <strong className="text-amber-700">{reputationScore} / 1.000</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLedgerOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-2.5 flex-1">
              {loadingLedger ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                  <span>Đang tải lịch sử điểm...</span>
                </div>
              ) : ledgerItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Chưa có giao dịch cộng/trừ điểm nào được ghi nhận.
                </div>
              ) : (
                ledgerItems.map((tx) => {
                  const isPositive = tx.points >= 0;
                  const dt = tx.createdAt ? new Date(tx.createdAt) : null;
                  const formattedDate = dt
                    ? `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
                    : '';
                  return (
                    <div
                      key={tx.id}
                      className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/60 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-semibold text-slate-800 leading-snug">
                          {tx.reason || 'Cập nhật điểm uy tín'}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {formattedDate} · Số dư sau giao dịch: <strong className="text-slate-600">{tx.balanceAfter}</strong>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold shrink-0 border ${
                          isPositive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {isPositive ? `+${tx.points}` : tx.points}đ
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex justify-end bg-slate-50/50">
              <button
                type="button"
                onClick={() => setIsLedgerOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
