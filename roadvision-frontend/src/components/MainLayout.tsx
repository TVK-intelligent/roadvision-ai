import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { AiChatWidget } from './AiChatWidget';
import { ScrollToTopButton } from './ScrollToTopButton';

interface MainLayoutProps {
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  const location = useLocation();
  const { user } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('roadvision_sidebar_collapsed') === 'true';
  });
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);

  useEffect(() => {
    localStorage.setItem('roadvision_sidebar_collapsed', String(isCollapsed));
  }, [isCollapsed]);

  const isWorkspaceUser = user?.role === 'ROLE_ADMIN' || user?.role === 'ROLE_STAFF';
  const isMapWorkspace = location.pathname.startsWith('/map');
  const isOperationalWorkspace =
    isMapWorkspace ||
    location.pathname.startsWith('/inspection-tasks') ||
    location.pathname.startsWith('/construction-tasks') ||
    location.pathname.startsWith('/dispatch') ||
    location.pathname.startsWith('/reports') ||
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/analytics');

  // Cổng Người dân & Khách: dùng Top Header ngang (không Sidebar trái) để không gian rộng thoáng
  if (!isWorkspaceUser) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] flex flex-col font-sans text-slate-800">
        <Navbar />

        <main
          className={`flex-1 w-full mx-auto ${
            isMapWorkspace
              ? 'max-w-[1600px] px-4 py-3 md:px-6 md:py-4'
              : 'max-w-7xl p-4 md:p-6 lg:p-7'
          }`}
        >
          {children}
        </main>

        <Footer compact={isMapWorkspace} />
        <ScrollToTopButton />
        <AiChatWidget />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] flex font-sans text-slate-800">
      {/* 1. Dark Sidebar Bên Trái (Chỉ dành cho Quản trị viên & Cán bộ kỹ thuật) */}
      <Sidebar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
      />

      {/* 2. Vùng Nội Dung Chính Bên Phải */}
      <div
        className={`
          flex-1 flex flex-col min-w-0 transition-all duration-200 ease-in-out
          ${isCollapsed ? 'md:ml-20' : 'md:ml-64'}
        `}
      >
        {/* Topbar Hiện Đại */}
        <Topbar
          onOpenMobileSidebar={() => setIsMobileOpen(true)}
        />

        {/* Nội dung trang theo từng Route */}
        <main
          className={`flex-1 w-full mx-auto ${
            isMapWorkspace
              ? 'max-w-[1600px] px-4 py-3 md:px-6 md:py-4'
              : 'max-w-7xl p-4 md:p-6 lg:p-7'
          }`}
        >
          {children}
        </main>

        {/* Footer: Thu gọn thành 1 dòng trên các màn hình tác nghiệp & bản đồ */}
        <Footer compact={isOperationalWorkspace} />
      </div>

      {/* Nút cuộn lên đầu trang & Trợ lý AI Chatbot */}
      <ScrollToTopButton />
      <AiChatWidget />
    </div>
  );
};
