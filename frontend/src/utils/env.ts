/**
 * Runtime environment configuration sourced from Vite env variables.
 */
export const DEFAULT_BACKEND_API_URL = 'http://localhost:8000/api/v1';

export const ENV = {
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL?.trim() || '',
  APP_ENV: import.meta.env.MODE,
  IS_DEV: import.meta.env.DEV,
} as const;

export function isBackendConfigured(): boolean {
  return ENV.API_BASE_URL.length > 0;
}

export function getResolvedApiBaseUrl(): string {
  return ENV.API_BASE_URL || DEFAULT_BACKEND_API_URL;
}
