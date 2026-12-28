import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type { ApiError } from '@/types';
import { ENV, isBackendConfigured } from '@/utils';

export const AUTH_TOKEN_STORAGE_KEY = 'civicai_access_token';
export const UNAUTHORIZED_EVENT = 'civicai:unauthorized';

function createBackendUnavailableError(): ApiError {
  return {
    status: 0,
    code: 'BACKEND_UNAVAILABLE',
    message:
      'FastAPI backend is not configured or unreachable. Configure VITE_API_BASE_URL (e.g. http://localhost:8000/api/v1) to connect live services.',
    isBackendUnavailable: true,
  };
}

interface SCMSBackendErrorPayload {
  success?: boolean;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
  detail?: string | Array<{ msg?: string; loc?: unknown[] }>;
  message?: string;
  code?: string;
  details?: unknown;
}

function extractBackendMessage(data: SCMSBackendErrorPayload | undefined): string | undefined {
  if (!data) return undefined;
  if (data.error?.message) return data.error.message;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    return data.detail.map((item) => item.msg || 'Validation error').join('; ');
  }
  if (data.message) return data.message;
  return undefined;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: ENV.API_BASE_URL || undefined,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (!isBackendConfigured()) {
      return Promise.reject(createBackendUnavailableError());
    }

    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) : null;

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error: unknown) => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<SCMSBackendErrorPayload> | ApiError) => {
    if ('isBackendUnavailable' in error && error.isBackendUnavailable) {
      return Promise.reject(error);
    }

    const axiosErr = error as AxiosError<SCMSBackendErrorPayload>;
    const status = axiosErr.response?.status ?? 0;

    if (status === 401) {
      const requestUrl = axiosErr.config?.url ?? '';
      const isAuthAttempt = /\/auth\/(login|register)\b/i.test(requestUrl);
      const hadToken = Boolean(getAuthToken());
      if (!isAuthAttempt) {
        clearAuthToken();
        if (hadToken && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
        }
      }
    }

    const payload = axiosErr.response?.data;
    const isNoResponse = status === 0 && !axiosErr.response;
    const isTimeout =
      isNoResponse &&
      (axiosErr.code === 'ECONNABORTED' ||
        axiosErr.code === 'ETIMEDOUT' ||
        /timeout/i.test(axiosErr.message ?? ''));
    const isNetworkError = isNoResponse && !isTimeout;
    const defaultStatusMessages: Record<number, string> = {
      401: 'Your session is invalid or expired. Please sign in again.',
      403: 'You do not have permission to perform this action.',
      404: 'The requested record or endpoint was not found.',
      409: 'An account with this email already exists. Please log in instead.',
      422: 'Submitted input failed validation. Please verify all fields.',
      500: 'Internal server error occurred on the CivicAI backend.',
    };

    const normalizedError: ApiError = {
      status,
      code:
        payload?.error?.code ??
        payload?.code ??
        (isTimeout
          ? 'REQUEST_TIMEOUT'
          : axiosErr.code ?? (isNetworkError ? 'BACKEND_UNAVAILABLE' : 'API_ERROR')),
      message: isTimeout
        ? 'The request timed out while the backend was finishing processing or warming up AI models. Please check My Complaints before retrying to avoid duplicate submissions.'
        : extractBackendMessage(payload) ??
          defaultStatusMessages[status] ??
          (isNetworkError
            ? 'Unable to reach the CivicAI FastAPI backend. Please verify the server is running.'
            : axiosErr.message || 'An unexpected error occurred.'),
      details: payload?.error?.details ?? payload?.details,
      isBackendUnavailable: isNetworkError,
      isTimeout,
    };

    return Promise.reject(normalizedError);
  },
);

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
}

export function clearAuthToken(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}
