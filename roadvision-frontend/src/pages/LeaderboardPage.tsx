import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Award,
  Star,
  Sparkles,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Gift,
  Search,
  ArrowRight,
  ChevronRight,
  Users,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { incidentApi } from '../services/incidentApi';
import { PageHeader } from '../components/ui/PageHeader';

export interface CitizenRank {
  rank: number;
  name: string;
  isCurrentUser?: boolean;
  avatarText: string;
  points: number;
  reputationScore?: number;
  tier: 'HẠNG VÀNG' | 'HẠNG BẠC' | 'HẠNG ĐỒNG' | 'TIÊU CHUẨN' | 'CẦN LƯU Ý';
  tierBadgeColor: string;
  reportsSent: number;
  resolvedHoles: number;
  badgeTitle: string;
  accuracyPercent: number;
}

// Phân hạng uy tín đồng bộ 100% với MyReportsPage & Backend (Thang điểm chuẩn 0 - 1.000)
const getReputationTier = (score: number) => {
  if (score >= 800) {
    return {
      tier: 'HẠNG VÀNG' as const,
      title: 'Hiệp sĩ giao thông',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    };
  }
  if (score >= 600) {
    return {
      tier: 'HẠNG BẠC' as const,
      title: 'Đôi mắt đô thị',
      badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    };
  }
  if (score >= 400) {
    return {
      tier: 'HẠNG ĐỒNG' as const,
      title: 'Thành viên tích cực',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    };
  }
  if (score >= 100) {
    return {
      tier: 'TIÊU CHUẨN' as const,
      title: 'Thành viên tiêu chuẩn',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    };
  }
  return {
    tier: 'CẦN LƯU Ý' as const,
    title: 'Cần lưu ý',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
  };
};

export const LeaderboardPage: React.FC = () => {
  const { user } = useAuth();
  const [period, setPeriod] = useState<'month' | 'quarter' | 'all'>('month');
  const [searchTerm, setSearchTerm] = useState('');
  const [apiData, setApiData] = useState<any[] | null>(null);

  const currentUserName = user?.fullName || '';
  const currentUserScore = Math.min(1000, Math.max(0, user?.reputationScore ?? 50));

  useEffect(() => {
    incidentApi.getCitizenLeaderboard(period === 'all' ? 'all' : 'month')
      .then((res) => {
        setApiData(res.data || []);
      })
      .catch((err) => {
        console.warn('Không thể tải bảng xếp hạng thực tế:', err);
      });
  }, [period]);

  // Danh sách công dân tham gia giám sát giao thông đô thị (Điểm chuẩn từ 0 - 1.000)
  const leaderboardData: CitizenRank[] = useMemo(() => {
    if (!apiData || apiData.length === 0) {
      return [];
    }

    return apiData.map((item, index) => {
      const isCurrent = Boolean(user?.id && item.userId === user.id);
      const pts = period === 'all' ? (item.reputationScore ?? 50) : (item.monthlyPoints ?? 0);
      const rep = item.reputationScore ?? 50;
      const tierInfo = getReputationTier(rep);
      const nameParts = (item.fullName || 'Thành viên').trim().split(' ');
      const initials = nameParts.length > 1
        ? (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase()
        : (item.fullName || 'TV').slice(0, 2).toUpperCase();
      const reportsSent = item.reportsSent || 0;
      const resolvedReports = item.resolvedReports || 0;
      const computedAccuracy = reportsSent > 0 ? Math.round((resolvedReports / reportsSent) * 100) : 0;

      return {
        rank: index + 1,
        name: item.fullName || 'Thành viên',
        isCurrentUser: isCurrent,
        avatarText: initials,
        points: pts,
        reputationScore: rep,
        tier: tierInfo.tier,
        tierBadgeColor: tierInfo.badgeClass,
        reportsSent,
        resolvedHoles: resolvedReports,
        badgeTitle: item.badgeTitle || tierInfo.title,
        accuracyPercent: computedAccuracy,
      };
    });
  }, [apiData, period, user?.id]);

  const filteredLeaderboard = leaderboardData.filter(
    (item) =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.badgeTitle.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const fallbackRank = (rank: number, label: string, icon: string): CitizenRank => ({
    rank,
    name: label,
    avatarText: icon,
    points: 0,
    reputationScore: 0,
    tier: 'TIÊU CHUẨN',
    tierBadgeColor: 'bg-slate-100 text-slate-800 border-slate-200',
    reportsSent: 0,
    resolvedHoles: 0,
    badgeTitle: 'Thành viên tiêu chuẩn',
    accuracyPercent: 100,
  });

  const top1 = leaderboardData[0] || fallbackRank(1, 'Đang cập nhật', '👑');
  const top2 = leaderboardData[1] || fallbackRank(2, 'Đang cập nhật', '🥈');
  const top3 = leaderboardData[2] || fallbackRank(3, 'Đang cập nhật', '🥉');

  const currentUserTier = getReputationTier(currentUserScore);

  return (
    <div className="flex flex-col gap-5 pb-6">
      {/* 1. Header đồng bộ & Card thành tích cá nhân */}
      <PageHeader
        eyebrow="Cộng đồng cùng chung tay"
        eyebrowIcon={<Trophy className="w-4 h-4 text-amber-500" />}
        eyebrowClassName="text-amber-700"
        title="Bảng vinh danh người đóng góp"
        description="Ghi nhận những người bạn tích cực chụp ảnh báo ổ gà, vết nứt, điểm ngập giúp đường phố được sửa chữa kịp thời và an toàn hơn."
        rightContent={
          user ? (
            <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                {currentUserName.charAt(0)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs text-slate-900 truncate max-w-[140px]">
                    {currentUserName}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${currentUserTier.badgeClass}`}>
                    {currentUserTier.tier}
                  </span>
                </div>
                <div className="text-[11px] text-amber-700 font-mono font-bold mt-0.5">
                  {currentUserScore} / 1.000 Điểm uy tín
                </div>
              </div>
            </div>
          ) : undefined
        }
      />

      {/* Thông tin cơ chế tính điểm & làm mới thi đua */}
      <div className="p-4 rounded-2xl bg-blue-50/80 border border-blue-200/80 flex items-start gap-3 text-xs text-blue-900 shadow-xs">
        <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-blue-950">Cách tính điểm & xếp hạng:</p>
          <p className="text-blue-800 leading-relaxed">
            • <strong>Điểm trong tháng:</strong> Tính từ những đóng góp trong tháng này và <em>tự động đặt lại về 0 vào ngày 1 hàng tháng</em> để mọi người cùng bắt đầu mới.
            <br />
            • <strong>Điểm uy tín lâu dài:</strong> Tích lũy từ <strong>0 đến 1.000 điểm</strong>, dùng để xếp hạng thành viên (Đồng / Bạc / Vàng) và giúp phản ánh của bạn được <strong>xử lý nhanh</strong> hơn.
            <br />
            • Nếu cùng đạt mốc 1.000 điểm, người đạt mốc trước sẽ xếp hạng cao hơn.
          </p>
        </div>
      </div>

      {/* 3. Bục vinh danh Top 3 Podium (Huy chương Vàng, Bạc, Đồng) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              Top 3 đóng góp nổi bật {period === 'all' ? 'từ trước đến nay' : 'tháng này'}
            </h2>
            <p className="text-xs text-slate-500">
              {period === 'all'
                ? 'Những người bạn có điểm uy tín tích lũy cao nhất (tối đa 1.000 điểm)'
                : 'Những người bạn đóng góp nhiều nhất trong tháng này (đặt lại vào đầu tháng)'}
            </p>
          </div>

          <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs">
            <button
              onClick={() => setPeriod('month')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                period === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Tháng này
            </button>
            <button
              onClick={() => setPeriod('all')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                period === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Tích lũy (0-1.000)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
          {/* Top 2 - Hạng Bạc */}
          <div className="p-5 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col items-center text-center relative overflow-hidden order-2 md:order-1">
            <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-sm absolute top-4 left-4">
              🥈 2
            </div>
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-slate-200 to-slate-100 p-1 mb-3 ring-4 ring-slate-100">
              <div className="w-full h-full rounded-full bg-slate-700 text-white flex items-center justify-center font-bold text-xl shadow-inner">
                {top2.avatarText}
              </div>
            </div>
            <h3 className="font-bold text-slate-900 text-base">{top2.name}</h3>
            <span className="text-xs text-sky-600 font-semibold mt-0.5">{top2.badgeTitle}</span>
            <div className="mt-3 px-3 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-xs font-mono font-bold">
              ⭐ {top2.points} {period === 'all' ? '/ 1.000 điểm uy tín' : 'điểm tháng'}
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              {top2.reportsSent} phản ánh • {top2.resolvedHoles} vị trí đã sửa xong
            </p>
          </div>

          {/* Top 1 - Quán Quân Công Dân Số */}
          <div className="p-6 rounded-3xl bg-gradient-to-b from-amber-50/80 via-white to-white border-2 border-amber-400 shadow-lg flex flex-col items-center text-center relative overflow-hidden order-1 md:order-2 transform md:-translate-y-2">
            <div className="absolute top-0 inset-x-0 bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 py-1 text-slate-950 font-extrabold text-[11px] tracking-wider uppercase">
              👑 Đóng góp số 1
            </div>
            <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-300 p-1 mb-3 mt-4 ring-4 ring-amber-100 shadow-md">
              <div className="w-full h-full rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-extrabold text-2xl">
                {top1.avatarText}
              </div>
            </div>
            <h3 className="font-extrabold text-slate-900 text-lg">{top1.name}</h3>
            <span className="text-xs text-amber-700 font-bold mt-0.5">{top1.badgeTitle}</span>
            <div className="mt-3 px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 text-sm font-mono font-extrabold shadow-sm">
              ⭐ {top1.points} {period === 'all' ? '/ 1.000 điểm uy tín' : 'điểm tháng'}
            </div>
            <p className="text-xs text-slate-600 mt-2 font-medium">
              {top1.reportsSent} phản ánh được duyệt • {top1.resolvedHoles} vị trí đã sửa xong
            </p>
          </div>

          {/* Top 3 - Hạng Ba */}
          <div className="p-5 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col items-center text-center relative overflow-hidden order-3">
            <div className="w-8 h-8 rounded-full bg-amber-700/20 text-amber-900 flex items-center justify-center font-bold text-sm absolute top-4 left-4">
              🥉 3
            </div>
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-700/30 to-amber-600/20 p-1 mb-3 ring-4 ring-amber-50">
              <div className="w-full h-full rounded-full bg-amber-800 text-white flex items-center justify-center font-bold text-xl shadow-inner">
                {top3.avatarText}
              </div>
            </div>
            <h3 className="font-bold text-slate-900 text-base">{top3.name}</h3>
            <span className="text-xs text-slate-600 font-semibold mt-0.5">{top3.badgeTitle}</span>
            <div className="mt-3 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-mono font-bold">
              ⭐ {top3.points} {period === 'all' ? '/ 1.000 điểm uy tín' : 'điểm tháng'}
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              {top3.reportsSent} phản ánh • {top3.resolvedHoles} vị trí đã sửa xong
            </p>
          </div>
        </div>
      </div>

      {/* 4. Bảng Xếp Hạng Toàn Bộ Công Dân */}
      <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" />
              Bảng xếp hạng cộng đồng
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {period === 'all'
                ? 'Xếp hạng dựa trên điểm uy tín tích lũy (0 - 1.000 điểm) và số sự cố đã sửa xong'
                : 'Xếp hạng trong tháng hiện tại (làm mới vào ngày 1 hàng tháng)'}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo tên hoặc danh hiệu..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="py-3 px-4 font-semibold text-center w-16">Hạng</th>
                <th className="py-3 px-4 font-semibold">Thành viên</th>
                <th className="py-3 px-4 font-semibold">Danh hiệu</th>
                <th className="py-3 px-4 font-semibold text-center">Phản ánh</th>
                <th className="py-3 px-4 font-semibold text-center">Đã sửa</th>
                <th className="py-3 px-4 font-semibold text-center">Cấp bậc</th>
                <th className="py-3 px-4 font-semibold text-right">
                  {period === 'all' ? 'Điểm uy tín' : 'Điểm tháng này'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLeaderboard.map((item) => (
                <tr
                  key={item.rank}
                  className={`transition-colors hover:bg-slate-50/80 ${
                    item.isCurrentUser ? 'bg-blue-50/70 font-semibold' : ''
                  }`}
                >
                  <td className="py-3.5 px-4 text-center font-mono font-bold">
                    {item.rank === 1 ? (
                      <span className="text-base">🥇</span>
                    ) : item.rank === 2 ? (
                      <span className="text-base">🥈</span>
                    ) : item.rank === 3 ? (
                      <span className="text-base">🥉</span>
                    ) : (
                      <span className="text-slate-500">#{item.rank}</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-700 text-xs shrink-0">
                        {item.avatarText}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">{item.name}</span>
                          {item.isCurrentUser && (
                            <span className="px-1.5 py-0.2 rounded bg-blue-600 text-[10px] text-white font-bold">
                              Bạn
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">Độ chính xác: {item.accuracyPercent}%</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 font-medium">{item.badgeTitle}</td>
                  <td className="py-3.5 px-4 text-center font-mono font-semibold text-slate-700">
                    {item.reportsSent}
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono font-semibold text-emerald-600">
                    {item.resolvedHoles}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${item.tierBadgeColor}`}>
                      {item.tier}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <span className="text-sm font-bold text-blue-600 font-mono tabular-nums whitespace-nowrap">
                      {period === 'all'
                        ? `⭐ ${item.points} / 1.000`
                        : `${item.points > 0 ? `+${item.points}` : '0'} điểm tháng`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Quy chế tích lũy Điểm Uy Tín & Cơ chế xử phạt vi phạm */}
      <div className="bg-slate-50 border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
        <div>
          <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
            <Gift className="w-5 h-5 text-amber-500" />
            Cách cộng & trừ điểm uy tín
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mỗi phản ánh chính xác của bạn đều được ghi nhận rõ ràng và công bằng.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-sky-600 font-bold text-sm">
              <span>+50 Điểm</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-900 text-xs">Phản ánh được duyệt</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Phản ánh của bạn được xác nhận đúng thực tế và đưa vào danh sách chờ sửa.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-emerald-600 font-bold text-sm">
              <span>+100 Điểm</span>
              <Trophy className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-900 text-xs">Sự cố đã sửa xong</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Đội thi công đã sửa chữa hoàn thiện và hoàn tất kiểm tra chất lượng.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-rose-200 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-rose-600 font-bold text-sm">
              <span>-100 Điểm</span>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-rose-800 text-xs">Thông tin không đúng sự thật</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Gửi ảnh lấy trên mạng hoặc báo thông tin sai sự thật sẽ bị trừ 100 điểm uy tín.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-slate-600 font-bold text-sm">
              <span>Không bị trừ điểm</span>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <h4 className="font-bold text-slate-900 text-xs">Trùng lặp / Lệch vị trí</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Nếu vô tình gửi trùng chỗ người khác đã báo hoặc lệch vị trí do sóng yếu, bạn sẽ không bị trừ điểm.
            </p>
          </div>
        </div>

        {/* Nút điều hướng nộp phản ánh */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-blue-50 border border-blue-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-blue-900">Cùng chung tay vì đường phố an toàn</h4>
              <p className="text-[11px] text-blue-700">
                Gặp ổ gà hay đoạn đường hư hỏng trên đường đi? Chụp ảnh gửi ngay để mọi người cùng đi lại an toàn hơn.
              </p>
            </div>
          </div>
          <Link
            to="/report"
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 shrink-0"
          >
            <span>Gửi phản ánh mới</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default LeaderboardPage;
