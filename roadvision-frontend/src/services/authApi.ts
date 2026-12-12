import axiosClient from './axiosClient';
import { AuthResponse } from '../types';

export const authApi = {
  login: (data: { email: string; password: string }) => {
    return axiosClient.post<AuthResponse>('/auth/login', data);
  },
  register: (data: { email: string; password: string; fullName: string; phone?: string; role?: string }) => {
    return axiosClient.post<AuthResponse>('/auth/register', data);
  },
  getCurrentUser: () => {
    return axiosClient.get<AuthResponse>('/auth/me');
  },
  updateProfile: (data: { fullName: string; phone?: string }) => {
    return axiosClient.put<AuthResponse>('/auth/profile', data);
  },
  changePassword: (data: { currentPassword: string; newPassword: string }) => {
    return axiosClient.put<{ message: string }>('/auth/change-password', data);
  },
};
