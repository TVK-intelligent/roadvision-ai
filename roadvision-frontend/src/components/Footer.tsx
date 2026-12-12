import React from 'react';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canAccessConstruction, canAccessInspection } from '../utils/roleHelpers';

interface FooterProps {
  compact?: boolean;
}

export const Footer: React.FC<FooterProps> = ({ compact = false }) => {
  const { user } = useAuth();
  const showInspection = canAccessInspection(user);
  const showConstruction = canAccessConstruction(user);

  if (compact) {
    return (
      <footer className="w-full bg-white/80 border-t border-slate-200 mt-auto">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-blue-600" />
            <span>© 2026 RoadVision • Chung tay giữ đường phố an toàn</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span>Bản đồ sự cố trực tuyến</span>
            <span>•</span>
            <span>Cập nhật theo thời gian thực</span>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="w-full bg-white border-t border-slate-200 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Cột 1: Thông tin hệ thống */}
          <div className="md:col-span-2 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-blue-600 text-white flex items-center justify-center font-bold">
                <Shield className="w-4 h-4" />
              </div>
              <div className="flex flex-col">
                <span className="font-semibold text-slate-900 text-sm leading-tight">RoadVision</span>
                <span className="text-[10px] text-slate-500 uppercase tracking-wide font-medium">
                  Nền tảng phản ánh & theo dõi sửa chữa đường bộ
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed max-w-md">
              Tiếp nhận phản ánh hư hỏng mặt đường, tự động nhận diện từ ảnh chụp và kết nối đội sửa chữa xử lý nhanh trên bản đồ.
            </p>
          </div>

          {/* Cột 2: Điều hướng công khai */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
              Khám phá
            </span>
            <ul className="flex flex-col gap-1.5 text-xs text-slate-600">
              <li>
                <Link to="/" className="hover:text-blue-600 transition-colors">
                  Trang chủ
                </Link>
              </li>
              <li>
                <Link to="/map" className="hover:text-blue-600 transition-colors">
                  Bản đồ sự cố
                </Link>
              </li>
              {user?.role !== 'ROLE_ADMIN' && (
                <li>
                  <Link to="/report" className="hover:text-blue-600 transition-colors">
                    Gửi phản ánh sự cố
                  </Link>
                </li>
              )}
              <li>
                <Link to="/photo-guide" className="hover:text-blue-600 transition-colors">
                  Hướng dẫn chụp ảnh
                </Link>
              </li>
              <li>
                <Link to="/leaderboard" className="hover:text-blue-600 transition-colors">
                  Bảng xếp hạng đóng góp
                </Link>
              </li>
            </ul>
          </div>

          {/* Cột 3: Lối tắt phù hợp đúng vai trò hiện tại */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
              {user ? 'Tiện ích của bạn' : 'Hướng dẫn & Hỗ trợ'}
            </span>
            <ul className="flex flex-col gap-1.5 text-xs text-slate-600">
              {user?.role === 'ROLE_ADMIN' && (
                <>
                  <li>
                    <Link to="/dispatch" className="hover:text-blue-600 transition-colors">
                      Điều phối xử lý
                    </Link>
                  </li>
                  <li>
                    <Link to="/reports" className="hover:text-blue-600 transition-colors">
                      Danh sách sự cố
                    </Link>
                  </li>
                  <li>
                    <Link to="/analytics" className="hover:text-blue-600 transition-colors">
                      Thống kê & Hiệu suất
                    </Link>
                  </li>
                </>
              )}

              {user?.role === 'ROLE_STAFF' && (
                <>
                  {showInspection && (
                    <li>
                      <Link to="/inspection-tasks" className="hover:text-blue-600 transition-colors">
                        Nhiệm vụ khảo sát
                      </Link>
                    </li>
                  )}
                  {showConstruction && (
                    <li>
                      <Link to="/construction-tasks" className="hover:text-blue-600 transition-colors">
                        Nhiệm vụ thi công
                      </Link>
                    </li>
                  )}
                  <li>
                    <Link to="/reports" className="hover:text-blue-600 transition-colors">
                      Danh sách sự cố
                    </Link>
                  </li>
                  <li>
                    <Link to="/notifications" className="hover:text-blue-600 transition-colors">
                      Thông báo
                    </Link>
                  </li>
                </>
              )}

              {user?.role === 'ROLE_CITIZEN' && (
                <>
                  <li>
                    <Link to="/my-reports" className="hover:text-blue-600 transition-colors">
                      Phản ánh của tôi
                    </Link>
                  </li>
                  <li>
                    <Link to="/feedback" className="hover:text-blue-600 transition-colors">
                      Đánh giá sau sửa chữa
                    </Link>
                  </li>
                  <li>
                    <Link to="/notifications" className="hover:text-blue-600 transition-colors">
                      Thông báo
                    </Link>
                  </li>
                </>
              )}

              {!user && (
                <>
                  <li>
                    <Link to="/map" className="hover:text-blue-600 transition-colors">
                      Xem bản đồ sự cố
                    </Link>
                  </li>
                  <li>
                    <Link to="/photo-guide" className="hover:text-blue-600 transition-colors">
                      Hướng dẫn chụp ảnh rõ nét
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>

        {/* Dải chân trang bản quyền */}
        <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div>
            <span>© 2026 RoadVision. Nền tảng phản ánh và theo dõi sửa chữa đường bộ.</span>
          </div>
          <div className="flex items-center gap-3">
            <span>Bản đồ sự cố trực tuyến</span>
            <span>•</span>
            <span>Hỗ trợ 24/7</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
