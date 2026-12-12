import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogIn, Home } from 'lucide-react';
import { Role } from '../types';
import { useAuth } from '../context/AuthContext';
import { getDefaultWorkspaceRoute, getRoleVisualMeta } from '../utils/roleHelpers';

interface AccessDeniedProps {
  requiredRoles?: Role[];
  requiredStaffScope?: 'INSPECTION' | 'CONSTRUCTION';
  userRole?: Role;
  onOpenLoginModal?: () => void;
}

export const AccessDenied: React.FC<AccessDeniedProps> = ({
  requiredRoles = [],
  requiredStaffScope,
  userRole,
  onOpenLoginModal,
}) => {
  const { user } = useAuth();
  const currentMeta = getRoleVisualMeta(user);
  const defaultWorkspace = getDefaultWorkspaceRoute(user);

  const getRoleDisplayName = (r?: string) => {
    switch (r) {
      case 'ROLE_ADMIN':
        return 'Quản trị viên';
      case 'ROLE_STAFF':
        return 'Kỹ thuật viên';
      case 'ROLE_CITIZEN':
        return 'Người dân';
      default:
        return r || 'Khách';
    }
  };

  return (
    <div className="min-h-[60vh] flex items-center justify-center py-8 px-4">
      <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant/40 rounded-3xl p-8 shadow-xl text-center flex flex-col items-center gap-5">
        {/* Biểu tượng an ninh 403 */}
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center ring-8 ring-rose-500/5 animate-pulse">
          <ShieldAlert className="w-9 h-9" />
        </div>

        {/* Tiêu đề & Thông báo */}
        <div className="flex flex-col gap-2">
          <span className="font-mono text-xs font-bold text-rose-600 tracking-wider uppercase">
            TRUY CẬP BỊ GIỚI HẠN
          </span>
          <h2 className="font-display text-2xl font-black text-on-surface">
            Bạn chưa thể vào trang này
          </h2>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            {user ? (
              <>
                Bạn đang dùng tài khoản{' '}
                <strong className="text-on-surface">
                  {currentMeta.roleLabel || getRoleDisplayName(userRole)}
                </strong>.{' '}
                Trang này chỉ dành cho{' '}
                <strong className="text-primary font-semibold">
                  {requiredStaffScope === 'INSPECTION'
                    ? 'Đội Khảo sát hoặc Quản trị viên'
                    : requiredStaffScope === 'CONSTRUCTION'
                      ? 'Đội Thi công hoặc Quản trị viên'
                      : requiredRoles.map(getRoleDisplayName).join(' hoặc ')}
                </strong>.
              </>
            ) : (
              'Bạn chưa đăng nhập vào RoadVision. Vui lòng đăng nhập bằng tài khoản phù hợp để tiếp tục.'
            )}
          </p>
        </div>

        {/* Hành động */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full mt-2">
          {!user && onOpenLoginModal ? (
            <button
              onClick={onOpenLoginModal}
              className="flex-1 w-full py-2.5 px-4 rounded-xl bg-primary text-on-primary text-xs font-bold shadow-md hover:bg-primary-container flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập ngay</span>
            </button>
          ) : (
            <Link
              to="/"
              className="flex-1 w-full py-2.5 px-4 rounded-xl bg-primary text-on-primary text-xs font-bold shadow-md hover:bg-primary-container flex items-center justify-center gap-2 transition-colors"
            >
              <Home className="w-4 h-4" />
              <span>Về trang chủ</span>
            </Link>
          )}

          <Link
            to={defaultWorkspace}
            className="flex-1 w-full py-2.5 px-4 rounded-xl bg-surface-container border border-outline-variant/40 text-on-surface text-xs font-semibold hover:bg-surface-container-high flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Trang của tôi</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
