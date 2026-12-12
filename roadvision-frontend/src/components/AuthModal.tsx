import React, { useState, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/authApi';
import { getDefaultWorkspaceRoute, shouldRedirectAfterRoleSwitch } from '../utils/roleHelpers';
import {
  Shield,
  ShieldCheck,
  Lock,
  Mail,
  User,
  Phone,
  AlertCircle,
  AlertTriangle,
  X,
  Compass,
  HardHat,
  ArrowRight,
  Search,
  Users,
  Wrench,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface DemoAccount {
  id: string;
  category: 'INSPECTION' | 'CONSTRUCTION' | 'ADMIN' | 'CITIZEN';
  label: string;
  roleBadge: string;
  fullName: string;
  email: string;
  sectorName: string;
  icon: React.ReactNode;
  badgeClass: string;
  cardClass: string;
  description: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  // 1. QUẢN TRỊ VIÊN (ADMIN)
  {
    id: 'ADMIN',
    category: 'ADMIN',
    label: 'Quản trị viên hệ thống',
    roleBadge: 'Quản trị viên',
    fullName: 'KS. Nguyễn Thị Phương Mai',
    email: 'admin@roadcare.gov.vn',
    sectorName: 'Ban quản lý hạ tầng',
    icon: <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />,
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    cardClass: 'hover:border-rose-400 hover:bg-rose-50/60 border-rose-200/80 bg-rose-50/20',
    description: 'Quản lý chung, duyệt báo cáo và phân công xử lý',
  },

  // 2. 4 ĐỘI KHẢO SÁT HIỆN TRƯỜNG (INSPECTION)
  {
    id: 'KS_1',
    category: 'INSPECTION',
    label: 'Đội khảo sát 1 (Bắc & Trung tâm)',
    roleBadge: 'Khảo sát 1',
    fullName: 'KS. Lý Công Hùng',
    email: 'ks.hanoi.1@roadcare.gov.vn',
    sectorName: 'Ba Đình, Hoàn Kiếm, Cầu Giấy',
    icon: <Compass className="w-4 h-4 text-sky-600 shrink-0" />,
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    cardClass: 'hover:border-sky-400 hover:bg-sky-50/60 border-sky-200/80 bg-sky-50/20',
    description: 'Kiểm tra, đo đạc thực tế và ước tính khối lượng sửa chữa',
  },
  {
    id: 'KS_2',
    category: 'INSPECTION',
    label: 'Đội khảo sát 2 (Phía Nam)',
    roleBadge: 'Khảo sát 2',
    fullName: 'KS. Đặng Đình Phúc',
    email: 'ks.hanoi.2@roadcare.gov.vn',
    sectorName: 'Thanh Xuân, Hoàng Mai, Thanh Trì',
    icon: <Compass className="w-4 h-4 text-sky-600 shrink-0" />,
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    cardClass: 'hover:border-sky-400 hover:bg-sky-50/60 border-sky-200/80 bg-sky-50/20',
    description: 'Kiểm tra điểm ngập úng, sụt lún mặt đường khu vực phía Nam',
  },
  {
    id: 'KS_3',
    category: 'INSPECTION',
    label: 'Đội khảo sát 3 (Phía Đông)',
    roleBadge: 'Khảo sát 3',
    fullName: 'KS. Phạm Tuấn Tùng',
    email: 'ks.hanoi.3@roadcare.gov.vn',
    sectorName: 'Long Biên, Gia Lâm, Đông Anh',
    icon: <Compass className="w-4 h-4 text-sky-600 shrink-0" />,
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    cardClass: 'hover:border-sky-400 hover:bg-sky-50/60 border-sky-200/80 bg-sky-50/20',
    description: 'Kiểm tra cầu vượt, vết nứt mặt đường và các tuyến phía Đông',
  },
  {
    id: 'KS_4',
    category: 'INSPECTION',
    label: 'Đội khảo sát 4 (Phía Tây)',
    roleBadge: 'Khảo sát 4',
    fullName: 'KS. Ngô Duy Hùng',
    email: 'ks.hanoi.4@roadcare.gov.vn',
    sectorName: 'Nam Từ Liêm, Bắc Từ Liêm, Hà Đông',
    icon: <Compass className="w-4 h-4 text-sky-600 shrink-0" />,
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    cardClass: 'hover:border-sky-400 hover:bg-sky-50/60 border-sky-200/80 bg-sky-50/20',
    description: 'Kiểm tra tuyến Đại lộ Thăng Long, đường vành đai và trục chính',
  },

  // 3. 4 ĐỘI THI CÔNG SỬA CHỮA (CONSTRUCTION)
  {
    id: 'TC_1',
    category: 'CONSTRUCTION',
    label: 'Đội thi công 1 (Bắc & Trung tâm)',
    roleBadge: 'Thi công 1',
    fullName: 'KS. Nguyễn Quang Thắng',
    email: 'tc.hanoi.1@roadcare.gov.vn',
    sectorName: 'Trải thảm nhựa & vá ổ gà',
    icon: <HardHat className="w-4 h-4 text-amber-600 shrink-0" />,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    cardClass: 'hover:border-amber-400 hover:bg-amber-50/60 border-amber-200/80 bg-amber-50/20',
    description: 'Vá ổ gà, trải nhựa và hoàn thiện lại mặt đường',
  },
  {
    id: 'TC_2',
    category: 'CONSTRUCTION',
    label: 'Đội thi công 2 (Phía Nam)',
    roleBadge: 'Thi công 2',
    fullName: 'KS. Bùi Hải Bình',
    email: 'tc.hanoi.2@roadcare.gov.vn',
    sectorName: 'Bơm thoát nước & xử lý ngập úng',
    icon: <HardHat className="w-4 h-4 text-amber-600 shrink-0" />,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    cardClass: 'hover:border-amber-400 hover:bg-amber-50/60 border-amber-200/80 bg-amber-50/20',
    description: 'Bơm hút nước, khơi thông cống rãnh và xử lý điểm ngập',
  },
  {
    id: 'TC_3',
    category: 'CONSTRUCTION',
    label: 'Đội thi công 3 (Phía Đông)',
    roleBadge: 'Thi công 3',
    fullName: 'KS. Hoàng Anh Khoa',
    email: 'tc.hanoi.3@roadcare.gov.vn',
    sectorName: 'Xử lý khe nứt mặt đường',
    icon: <HardHat className="w-4 h-4 text-amber-600 shrink-0" />,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    cardClass: 'hover:border-amber-400 hover:bg-amber-50/60 border-amber-200/80 bg-amber-50/20',
    description: 'Trám vá và gia cố các vết nứt trên mặt đường',
  },
  {
    id: 'TC_4',
    category: 'CONSTRUCTION',
    label: 'Đội thi công 4 (Phía Tây)',
    roleBadge: 'Thi công 4',
    fullName: 'KS. Dương Quốc Thắng',
    email: 'tc.hanoi.4@roadcare.gov.vn',
    sectorName: 'Dọn dẹp vật cản & giải tỏa đường',
    icon: <HardHat className="w-4 h-4 text-amber-600 shrink-0" />,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    cardClass: 'hover:border-amber-400 hover:bg-amber-50/60 border-amber-200/80 bg-amber-50/20',
    description: 'Dọn cây đổ, đất đá và vật cản để thông xe an toàn',
  },

  // 4. NGƯỜI DÂN (CITIZEN)
  {
    id: 'CITIZEN',
    category: 'CITIZEN',
    label: 'Người dân gửi phản ánh (Hà Nội)',
    roleBadge: 'Người dân',
    fullName: 'Lê Hoàng An (850 điểm uy tín)',
    email: 'citizen.an@gmail.com',
    sectorName: 'Khu vực Thanh Xuân & Cầu Giấy',
    icon: <User className="w-4 h-4 text-emerald-600 shrink-0" />,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    cardClass: 'hover:border-emerald-400 hover:bg-emerald-50/60 border-emerald-200/80 bg-emerald-50/20',
    description: 'Gửi ảnh báo hư hỏng đường, theo dõi tiến độ và đánh giá sau sửa chữa',
  },
];

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, switchRoleWithCredentials } = useAuth();
  const [isLoginTab, setIsLoginTab] = useState<boolean>(true);

  // Tab lọc demo accounts & thanh tìm kiếm
  const [demoTab, setDemoTab] = useState<'ALL' | 'INSPECTION' | 'CONSTRUCTION' | 'ADMIN_CITIZEN'>('ALL');
  const [demoSearch, setDemoSearch] = useState<string>('');

  const enableDemoAuth = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_AUTH === 'true';

  // Form Đăng nhập
  const [email, setEmail] = useState<string>(enableDemoAuth ? 'admin@roadcare.gov.vn' : '');
  const [password, setPassword] = useState<string>(enableDemoAuth ? '12345678' : '');

  // Form Đăng ký
  const [regFullName, setRegFullName] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regPhone, setRegPhone] = useState<string>('');
  const [regPassword, setRegPassword] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const filteredDemoAccounts = useMemo(() => {
    return DEMO_ACCOUNTS.filter((acc) => {
      // 1. Lọc theo Tab danh mục
      if (demoTab === 'INSPECTION' && acc.category !== 'INSPECTION') return false;
      if (demoTab === 'CONSTRUCTION' && acc.category !== 'CONSTRUCTION') return false;
      if (demoTab === 'ADMIN_CITIZEN' && acc.category !== 'ADMIN' && acc.category !== 'CITIZEN') return false;

      // 2. Lọc theo từ khóa tìm kiếm
      if (demoSearch.trim()) {
        const q = demoSearch.toLowerCase().trim();
        return (
          acc.label.toLowerCase().includes(q) ||
          acc.fullName.toLowerCase().includes(q) ||
          acc.email.toLowerCase().includes(q) ||
          acc.sectorName.toLowerCase().includes(q) ||
          acc.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [demoTab, demoSearch]);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await authApi.login({ email, password });
      const nextUser = login(res.data);
      onClose();
      if (shouldRedirectAfterRoleSwitch(location.pathname)) {
        navigate(getDefaultWorkspaceRoute(nextUser));
      }
    } catch (err: any) {
      setErrorMessage(
        err.response?.data?.message || 'Email hoặc mật khẩu không chính xác'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await authApi.register({
        email: regEmail,
        password: regPassword,
        fullName: regFullName,
        phone: regPhone,
        role: 'ROLE_CITIZEN',
      });
      login(res.data);
      onClose();
    } catch (err: any) {
      setErrorMessage(
        err.response?.data?.message || 'Đăng ký không thành công. Vui lòng kiểm tra lại.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (acc: DemoAccount) => {
    setEmail(acc.email);
    setPassword('12345678');
    setLoading(true);
    setErrorMessage(null);
    try {
      const nextUser = await switchRoleWithCredentials(acc.email);
      onClose();
      if (shouldRedirectAfterRoleSwitch(location.pathname)) {
        navigate(getDefaultWorkspaceRoute(nextUser));
      }
    } catch (err: any) {
      setErrorMessage(
        err.response?.data?.message || 'Không thể đăng nhập bằng tài khoản mẫu này'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white max-w-2xl w-full max-h-[92vh] rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-sm">Đăng nhập RoadVision</h2>
              <p className="text-xs text-slate-500">Dành cho người dân, kỹ thuật viên và quản trị viên</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
            title="Đóng cửa sổ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Đăng nhập / Đăng ký */}
        <div className="grid grid-cols-2 border-b border-slate-200 text-xs font-semibold shrink-0">
          <button
            onClick={() => {
              setIsLoginTab(true);
              setErrorMessage(null);
            }}
            className={`py-2.5 text-center transition-colors cursor-pointer ${
              isLoginTab
                ? 'border-b-2 border-blue-600 text-blue-600 bg-white'
                : 'text-slate-600 hover:text-slate-900 bg-slate-50'
            }`}
          >
            Đăng nhập
          </button>
          <button
            onClick={() => {
              setIsLoginTab(false);
              setErrorMessage(null);
            }}
            className={`py-2.5 text-center transition-colors cursor-pointer ${
              !isLoginTab
                ? 'border-b-2 border-blue-600 text-blue-600 bg-white'
                : 'text-slate-600 hover:text-slate-900 bg-slate-50'
            }`}
          >
            Đăng ký
          </button>
        </div>

        {/* Body (Có thanh cuộn mượt mà) */}
        <div className="p-5 sm:p-6 overflow-y-auto flex flex-col gap-4">
          {errorMessage && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isLoginTab ? (
            <div className="flex flex-col gap-4">
              {/* Form Đăng nhập thủ công */}
              <form onSubmit={handleLoginSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent font-medium"
                      placeholder="name@roadcare.gov.vn"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Mật khẩu</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                      placeholder="••••••••"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-sm hover:shadow"
                  >
                    {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                  </button>
                </div>
              </form>

              {/* KHU VỰC CHỌN NHANH TÀI KHOẢN DEMO (Chỉ hiển thị ở môi trường DEV / Demo) */}
              {enableDemoAuth && (
              <div className="pt-2 flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>Dùng thử nhanh với tài khoản mẫu:</span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                    Mật khẩu: 12345678
                  </span>
                </div>

                {/* Thanh Tabs phân loại nhóm tài khoản */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setDemoTab('ALL')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 cursor-pointer ${
                      demoTab === 'ALL'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    Tất cả ({DEMO_ACCOUNTS.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setDemoTab('INSPECTION')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                      demoTab === 'INSPECTION'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'bg-sky-50 text-sky-700 border border-sky-200/80 hover:bg-sky-100'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>4 đội khảo sát</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDemoTab('CONSTRUCTION')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                      demoTab === 'CONSTRUCTION'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-amber-50 text-amber-700 border border-amber-200/80 hover:bg-amber-100'
                    }`}
                  >
                    <HardHat className="w-3.5 h-3.5" />
                    <span>4 đội thi công</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDemoTab('ADMIN_CITIZEN')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                      demoTab === 'ADMIN_CITIZEN'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'bg-rose-50 text-rose-700 border border-rose-200/80 hover:bg-rose-100'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Quản trị & Người dân</span>
                  </button>
                </div>

                {/* Thanh tìm kiếm nhanh */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={demoSearch}
                    onChange={(e) => setDemoSearch(e.target.value)}
                    placeholder="Tìm nhanh theo khu vực, tên đội hoặc tên người dùng..."
                    className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent font-medium transition-colors"
                  />
                  {demoSearch && (
                    <button
                      type="button"
                      onClick={() => setDemoSearch('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Lưới danh sách tài khoản Demo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredDemoAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleQuickLogin(acc)}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 cursor-pointer group shadow-2xs hover:shadow-md ${acc.cardClass}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 group-hover:text-blue-700">
                          {acc.icon}
                          <span className="truncate">{acc.label}</span>
                        </div>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${acc.badgeClass}`}>
                          {acc.roleBadge}
                        </span>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-slate-800 font-semibold truncate">
                          {acc.fullName}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium truncate">
                          📍 {acc.sectorName}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono pt-1.5 border-t border-slate-200/70 mt-0.5">
                        <span className="truncate max-w-[150px]">{acc.email}</span>
                        <span className="text-blue-700 font-sans font-bold group-hover:underline flex items-center gap-1 text-[11px]">
                          Chọn <ArrowRight className="w-3 h-3 inline transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </button>
                  ))}

                  {filteredDemoAccounts.length === 0 && (
                    <div className="sm:col-span-2 p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      Không tìm thấy tài khoản nào khớp với từ khóa "{demoSearch}".
                    </div>
                  )}
                </div>
              </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên *</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-md bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                    placeholder="Nguyễn Văn A"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-md bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                    placeholder="nguyenvana@gmail.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-md bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                    placeholder="0912345678"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mật khẩu *</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-md bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                    placeholder="Tối thiểu 6 ký tự"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-1 w-full py-2 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {loading ? 'Đang tạo tài khoản...' : 'Đăng ký tài khoản'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
