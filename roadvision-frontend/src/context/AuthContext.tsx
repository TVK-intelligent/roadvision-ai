import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, Role, AuthResponse } from '../types';
import { authApi } from '../services/authApi';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (authData: AuthResponse) => void;
  logout: () => void;
  refreshUserProfile: () => Promise<void>;
  hasRole: (roles: Role | Role[]) => boolean;
  switchRoleWithCredentials: (roleOrEmail: string, customPassword?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const savedUser = localStorage.getItem('user');
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [token, setToken] = useState<string | null>(() => {
    const savedToken = localStorage.getItem('token');
    return savedToken && savedToken !== 'demo-token' ? savedToken : null;
  });

  const login = (authData: AuthResponse) => {
    setToken(authData.token);
    const userData: User = {
      id: authData.userId,
      email: authData.email,
      fullName: authData.fullName,
      role: authData.role,
      reputationScore: authData.reputationScore ?? 50,
      teamId: authData.teamId,
      teamName: authData.teamName,
      teamType: authData.teamType,
      isTeamLeader: authData.isTeamLeader,
    };
    setUser(userData);
    localStorage.setItem('token', authData.token);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  const refreshUserProfile = async () => {
    if (!token) return;
    try {
      const res = await authApi.getCurrentUser();
      if (res.data) {
        setUser((prev) => {
          const updated: User = {
            id: res.data.userId,
            email: res.data.email,
            fullName: res.data.fullName,
            role: res.data.role,
            reputationScore: res.data.reputationScore ?? 50,
            avatarUrl: prev?.avatarUrl,
            phone: prev?.phone,
            teamId: res.data.teamId ?? prev?.teamId,
            teamName: res.data.teamName ?? prev?.teamName,
            teamType: res.data.teamType ?? prev?.teamType,
            isTeamLeader: res.data.isTeamLeader ?? prev?.isTeamLeader,
          };
          localStorage.setItem('user', JSON.stringify(updated));
          return updated;
        });
      }
    } catch (err) {
      console.warn('Làm mới thông tin người dùng thất bại:', err);
    }
  };

  const switchRoleWithCredentials = async (roleOrEmail: string, customPassword = '12345678') => {
    let targetEmail = 'admin@roadcare.gov.vn';
    if (roleOrEmail === 'ROLE_STAFF' || roleOrEmail === 'INSPECTION') {
      targetEmail = 'ks.hanoi.1@roadcare.gov.vn';
    } else if (roleOrEmail === 'CONSTRUCTION') {
      targetEmail = 'tc.hanoi.1@roadcare.gov.vn';
    } else if (roleOrEmail === 'INSPECTION_DANANG') {
      targetEmail = 'ks.danang.1@roadcare.gov.vn';
    } else if (roleOrEmail === 'ROLE_CITIZEN' || roleOrEmail === 'CITIZEN') {
      targetEmail = 'citizen.an@gmail.com';
    } else if (roleOrEmail === 'ROLE_ADMIN' || roleOrEmail === 'ADMIN') {
      targetEmail = 'admin@roadcare.gov.vn';
    } else if (roleOrEmail.includes('@')) {
      targetEmail = roleOrEmail;
    }

    try {
      const res = await authApi.login({ email: targetEmail, password: customPassword });
      login(res.data);
    } catch (err) {
      console.error('Đăng nhập nhanh thất bại:', err);
      throw err;
    }
  };

  // Giữ phiên đăng nhập từ localStorage và tự động đồng bộ hồ sơ mới nhất từ backend
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      refreshUserProfile();
    }
  }, []);

  const hasRole = (roles: Role | Role[]) => {
    if (!user) return false;
    if (Array.isArray(roles)) {
      return roles.includes(user.role);
    }
    return user.role === roles;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        login,
        logout,
        refreshUserProfile,
        hasRole,
        switchRoleWithCredentials,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
