import type {
  AuthTokenResponse,
  AuthUser,
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
  UpdateProfileRequest,
} from '@/types';
import { apiClient, clearAuthToken, setAuthToken } from './apiClient';
import { API_CONFIG } from './apiConfig';

export const authService = {
  async login(payload: LoginRequest): Promise<AuthTokenResponse> {
    clearAuthToken();
    const response = await apiClient.post<AuthTokenResponse>(
      API_CONFIG.endpoints.auth.login,
      {
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
      },
    );
    if (response.data.access_token) {
      setAuthToken(response.data.access_token);
    }
    return response.data;
  },

  async register(payload: RegisterRequest): Promise<AuthUser> {
    const response = await apiClient.post<AuthUser>(
      API_CONFIG.endpoints.auth.register,
      {
        full_name: payload.full_name.trim(),
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        ...(payload.phone ? { phone: payload.phone.trim() } : {}),
        ...(payload.address ? { address: payload.address.trim() } : {}),
      },
    );
    return response.data;
  },

  async getCurrentUser(): Promise<AuthUser> {
    const response = await apiClient.get<AuthUser>(API_CONFIG.endpoints.auth.me);
    return response.data;
  },

  async updateProfile(payload: UpdateProfileRequest): Promise<AuthUser> {
    const response = await apiClient.patch<AuthUser>(
      API_CONFIG.endpoints.auth.me,
      payload,
    );
    return response.data;
  },

  async changePassword(payload: ChangePasswordRequest): Promise<{ message: string }> {
    const response = await apiClient.post<{ message?: string; success?: boolean }>(
      API_CONFIG.endpoints.auth.changePassword,
      payload,
    );
    return { message: response.data.message || 'Password updated successfully.' };
  },

  logout(): void {
    clearAuthToken();
  },
};
