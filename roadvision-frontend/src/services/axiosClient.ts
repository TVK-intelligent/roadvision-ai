import axios from 'axios';
import { notifyAuthExpired } from '../utils/roleHelpers';

/**
 * Làm sạch chuỗi thông báo lỗi kỹ thuật để tránh lộ mã HTTP, enum, hoặc tiền tố hệ thống trên giao diện
 */
export function cleanErrorMessage(rawMsg: any): string {
  if (!rawMsg || typeof rawMsg !== 'string') return '';
  let msg = rawMsg.trim();

  // Loại bỏ các tiền tố lỗi kỹ thuật phía backend nếu còn sót
  msg = msg.replace(/^Đã xảy ra lỗi hệ thống:\s*/gi, '');
  msg = msg.replace(/^\d{3}\s+[A-Z_]+[:\s]*/gi, '');

  // Loại bỏ dấu ngoặc kép bọc quanh nếu chuỗi trả về dạng "..."
  if ((msg.startsWith('"') && msg.endsWith('"')) || (msg.startsWith("'") && msg.endsWith("'"))) {
    msg = msg.slice(1, -1).trim();
  }

  // Lặp lại 1 lần nữa phòng trường hợp lồng nhau
  msg = msg.replace(/^\d{3}\s+[A-Z_]+[:\s]*/gi, '').trim();
  if ((msg.startsWith('"') && msg.endsWith('"')) || (msg.startsWith("'") && msg.endsWith("'"))) {
    msg = msg.slice(1, -1).trim();
  }

  return msg;
}

/**
 * Trích xuất thông báo lỗi an toàn, chuẩn UI/UX từ Axios error hoặc ngoại lệ bất kỳ
 */
export function getApiErrorMessage(error: any, fallbackMessage = 'Đã có lỗi xảy ra, vui lòng thử lại sau.'): string {
  if (!error) return fallbackMessage;

  // 1. Kiểm tra message từ response của backend
  const backendMsg = error.response?.data?.message;
  if (backendMsg && typeof backendMsg === 'string') {
    const cleaned = cleanErrorMessage(backendMsg);
    if (cleaned) return cleaned;
  }

  // 2. Nếu đối tượng lỗi truyền vào trực tiếp là string
  if (typeof error === 'string') {
    return cleanErrorMessage(error) || fallbackMessage;
  }

  // 3. Xử lý các mã lỗi mạng phổ biến từ Axios
  const errStr = String(error.message || '');
  if (error.code === 'ECONNABORTED' || errStr.toLowerCase().includes('timeout')) {
    return 'Kết nối tới máy chủ quá thời gian. Vui lòng kiểm tra lại mạng.';
  }
  if (errStr.toLowerCase().includes('network error')) {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại kết nối mạng.';
  }
  if (error.response?.status === 429 || errStr.includes('429')) {
    return 'Hệ thống đang tiếp nhận nhiều yêu cầu. Vui lòng chờ ít phút trước khi thử lại.';
  }
  if (error.response?.status === 403) {
    return 'Bạn không có quyền thực hiện thao tác này.';
  }
  if (error.response?.status === 404) {
    return 'Dữ liệu yêu cầu không tồn tại trên hệ thống.';
  }
  if (error.response?.status === 500) {
    return 'Hệ thống đang bảo trì hoặc gặp sự cố gián đoạn. Vui lòng thử lại sau ít phút.';
  }

  // Không hiển thị chuỗi kỹ thuật "AxiosError: ..." trực tiếp cho người dùng
  if (errStr && !errStr.includes('AxiosError') && !errStr.includes('Request failed with status code')) {
    return cleanErrorMessage(errStr);
  }

  return fallbackMessage;
}

const axiosClient = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor tự động gán Bearer Token vào mọi yêu cầu
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor xử lý lỗi chung (vd: hết hạn token, chuẩn hóa thông điệp lỗi)
axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      notifyAuthExpired();
    }
    // Tự động làm sạch error.response.data.message nếu có
    if (error.response?.data?.message) {
      error.response.data.message = cleanErrorMessage(error.response.data.message);
    }
    return Promise.reject(error);
  }
);

export default axiosClient;
