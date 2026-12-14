import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import {
  Shield,
  LayoutDashboard,
  Map,
  PlusCircle,
  ClipboardList,
  MessageSquareHeart,
  Trophy,
  BookOpen,
  Bell,
  LogIn,
  LogOut,
  ChevronDown,
  Menu,
  X,
  Star,
  Repeat,
  UserCog,
} from 'lucide-react';
import { AuthModal } from './AuthModal';
import { AccountProfileModal } from './AccountProfileModal';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();

  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState<boolean>(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const navLinkClass = (path: string) =>
    `px-3 py-2 rounded-lg text-[13px] font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
      isActive(path)
        ? 'bg-blue-50 text-blue-700 font-semibold'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
    }`;

  const closeMobile = () => setIsMobileMenuOpen(false);

  const handleLogout = () => {
    setIsUserMenuOpen(false);
    setIsMobileMenuOpen(false);
    logout();
    navigate('/');
  };

  return (
    <>
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-2xs">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-3">
          {/* 1. Logo thương hiệu */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20 group-hover:scale-105 transition-transform">
              <Shield className="w-4.5 h-4.5" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-bold text-sm tracking-tight text-slate-900">ROADVISION</span>
              <span className="text-[10px] text-slate-500 font-medium mt-0.5">
                Cổng phản ánh đường bộ
              </span>
            </div>
          </Link>

          {/* 2. Menu điều hướng ngang (Desktop) */}
          <nav className="hidden lg:flex items-center gap-1">
            <Link to="/" className={navLinkClass('/')}>
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Trang chủ</span>
            </Link>

            <Link to="/map" className={navLinkClass('/map')}>
              <Map className="w-3.5 h-3.5" />
              <span>Bản đồ sự cố</span>
            </Link>

            {user?.role === 'ROLE_CITIZEN' && (
              <>
                <Link to="/my-reports" className={navLinkClass('/my-reports')}>
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Phản ánh của tôi</span>
                </Link>
                <Link to="/feedback" className={navLinkClass('/feedback')}>
                  <MessageSquareHeart className="w-3.5 h-3.5" />
                  <span>Đánh giá</span>
                </Link>
              </>
            )}

            <Link to="/leaderboard" className={navLinkClass('/leaderboard')}>
              <Trophy className="w-3.5 h-3.5" />
              <span>Bảng xếp hạng</span>
            </Link>

            <Link to="/photo-guide" className={navLinkClass('/photo-guide')}>
              <BookOpen className="w-3.5 h-3.5" />
              <span>Hướng dẫn</span>
            </Link>
          </nav>

          {/* 3. Hành động & Tài khoản (Phải) */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* CTA chính: Báo sự cố */}
            <Link
              to="/report"
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all shadow-xs whitespace-nowrap ${
                isActive('/report')
                  ? 'bg-blue-700 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Báo sự cố</span>
              <span className="sm:hidden">Báo mới</span>
            </Link>

            {/* Chuông thông báo (khi đã đăng nhập) */}
            {user && (
              <Link
                to="/notifications"
                className={`relative w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
                  isActive('/notifications')
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
                title="Thông báo"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-xs">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            )}

            {/* Menu tài khoản hoặc nút Đăng nhập */}
            {user ? (
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {user.fullName?.charAt(0).toUpperCase() || 'U'}
                  </div>
                  <div className="hidden md:flex flex-col items-start leading-tight max-w-[130px]">
                    <span className="text-xs font-semibold text-slate-900 truncate w-full">
                      {user.fullName}
                    </span>
                    <span
                      className="text-[10px] font-semibold text-amber-600 inline-flex items-center gap-0.5 tabular-nums"
                      title="Điểm uy tín tích lũy (0–1.000), không reset theo tháng"
                    >
                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                      {user.reputationScore ?? 50} uy tín
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                </button>

                {isUserMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-50">
                    <div className="px-3.5 py-2.5 border-b border-slate-100">
                      <div className="text-xs font-bold text-slate-900 truncate">{user.fullName}</div>
                      <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                      <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold tabular-nums">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        <span>{user.reputationScore ?? 50} / 1.000 Điểm uy tín (tích lũy)</span>
                      </div>
                    </div>

                    <div className="py-1">
                      <Link
                        to="/my-reports"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-blue-600" />
                        <span>Phản ánh của tôi</span>
                      </Link>
                      <Link
                        to="/feedback"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                      >
                        <MessageSquareHeart className="w-3.5 h-3.5 text-sky-600" />
                        <span>Đánh giá sửa chữa</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setIsProfileModalOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <UserCog className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Hồ sơ & Đổi mật khẩu</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setIsAuthModalOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Repeat className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Đổi tài khoản / Vai trò</span>
                      </button>
                    </div>

                    <div className="pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-blue-600" />
                <span>Đăng nhập</span>
              </button>
            )}

            {/* Nút Menu Mobile */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="lg:hidden w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
              aria-label="Mở menu điều hướng"
            >
              {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Menu xổ xuống trên Mobile / Tablet */}
        {isMobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 shadow-lg px-4 py-3 space-y-1">
            <Link to="/" onClick={closeMobile} className={`w-full ${navLinkClass('/')}`}>
              <LayoutDashboard className="w-4 h-4" />
              <span>Trang chủ</span>
            </Link>
            <Link to="/map" onClick={closeMobile} className={`w-full ${navLinkClass('/map')}`}>
              <Map className="w-4 h-4" />
              <span>Bản đồ sự cố</span>
            </Link>
            {user?.role === 'ROLE_CITIZEN' && (
              <>
                <Link to="/my-reports" onClick={closeMobile} className={`w-full ${navLinkClass('/my-reports')}`}>
                  <ClipboardList className="w-4 h-4" />
                  <span>Phản ánh của tôi</span>
                </Link>
                <Link to="/feedback" onClick={closeMobile} className={`w-full ${navLinkClass('/feedback')}`}>
                  <MessageSquareHeart className="w-4 h-4" />
                  <span>Đánh giá sửa chữa</span>
                </Link>
              </>
            )}
            <Link to="/leaderboard" onClick={closeMobile} className={`w-full ${navLinkClass('/leaderboard')}`}>
              <Trophy className="w-4 h-4" />
              <span>Bảng xếp hạng</span>
            </Link>
            <Link to="/photo-guide" onClick={closeMobile} className={`w-full ${navLinkClass('/photo-guide')}`}>
              <BookOpen className="w-4 h-4" />
              <span>Hướng dẫn chụp ảnh</span>
            </Link>
          </div>
        )}
      </header>

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      <AccountProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
    </>
  );
};
