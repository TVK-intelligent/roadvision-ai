import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Role } from '../types';
import { canAccessConstruction, canAccessInspection } from '../utils/roleHelpers';
import { AccessDenied } from './AccessDenied';
import { AuthModal } from './AuthModal';

interface ProtectedRouteProps {
  allowedRoles?: Role[];
  requiredStaffScope?: 'INSPECTION' | 'CONSTRUCTION';
  children: React.ReactElement;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  requiredStaffScope,
  children,
}) => {
  const { user, isAuthenticated } = useAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // 1. Chưa đăng nhập
  if (!isAuthenticated || !user) {
    return (
      <>
        <AccessDenied
          requiredRoles={allowedRoles}
          onOpenLoginModal={() => setIsAuthModalOpen(true)}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
        />
      </>
    );
  }

  // 2. Đã đăng nhập nhưng không có vai trò phù hợp
  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return (
      <>
        <AccessDenied
          requiredRoles={allowedRoles}
          userRole={user.role}
          onOpenLoginModal={() => setIsAuthModalOpen(true)}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
        />
      </>
    );
  }

  // 3. Kiểm tra phạm vi tổ đội đối với Cán bộ (Khảo sát vs Thi công)
  if (requiredStaffScope === 'INSPECTION' && !canAccessInspection(user)) {
    return (
      <>
        <AccessDenied
          requiredRoles={allowedRoles}
          requiredStaffScope="INSPECTION"
          userRole={user.role}
          onOpenLoginModal={() => setIsAuthModalOpen(true)}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
        />
      </>
    );
  }

  if (requiredStaffScope === 'CONSTRUCTION' && !canAccessConstruction(user)) {
    return (
      <>
        <AccessDenied
          requiredRoles={allowedRoles}
          requiredStaffScope="CONSTRUCTION"
          userRole={user.role}
          onOpenLoginModal={() => setIsAuthModalOpen(true)}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
        />
      </>
    );
  }

  // 4. Đầy đủ quyền hạn
  return children;
};
