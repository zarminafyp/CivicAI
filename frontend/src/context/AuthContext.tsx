import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AUTH_TOKEN_STORAGE_KEY,
  authService,
  clearAuthToken,
  getAuthToken,
  UNAUTHORIZED_EVENT,
} from '@/services/api';
import type { AuthUser, LoginRequest, RegisterRequest, UserRole } from '@/types';
import { isBackendConfigured } from '@/utils';
import { AuthContext } from './auth.context';

export function getDashboardPathForRole(role: UserRole): string {
  switch (role) {
    case 'citizen':
      return '/citizen/dashboard';
    case 'officer':
      return '/officer/dashboard';
    case 'admin':
      return '/admin/dashboard';
  }
}

export function getLoginPathForRole(role?: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin/login';
    case 'officer':
      return '/officer/login';
    default:
      return '/login';
  }
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const backendConfigured = isBackendConfigured();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const hydrateSession = useCallback(async () => {
    setIsLoading(true);

    const token = getAuthToken();
    if (!backendConfigured || !token) {
      if (!token) clearAuthToken();
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const currentUser = await authService.getCurrentUser();
      setUser(currentUser);
    } catch {
      clearAuthToken();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [backendConfigured]);

  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearAuthToken();
      setUser(null);
      if (typeof window !== 'undefined') {
        const hash = window.location.hash || '';
        const isProtectedAdminRoute =
          hash.startsWith('#/admin') && !hash.startsWith('#/admin/login');
        const isProtectedOfficerRoute =
          hash.startsWith('#/officer') && !hash.startsWith('#/officer/login');
        const isProtectedCitizenRoute = hash.startsWith('#/citizen');

        if (isProtectedAdminRoute) {
          window.location.hash = '#/admin/login';
        } else if (isProtectedOfficerRoute) {
          window.location.hash = '#/officer/login';
        } else if (isProtectedCitizenRoute) {
          window.location.hash = '#/login';
        }
      }
    };

    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== AUTH_TOKEN_STORAGE_KEY) return;
      if (!event.newValue) {
        setUser(null);
      } else {
        void hydrateSession();
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [hydrateSession]);

  const login = useCallback(async (payload: LoginRequest): Promise<AuthUser> => {
    await authService.login(payload);
    const hydratedUser = await authService.getCurrentUser();
    setUser(hydratedUser);
    return hydratedUser;
  }, []);

  const register = useCallback(async (payload: RegisterRequest): Promise<AuthUser> => {
    return authService.register(payload);
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    if (!backendConfigured || !getAuthToken()) return user;
    const currentUser = await authService.getCurrentUser();
    setUser(currentUser);
    return currentUser;
  }, [backendConfigured, user]);

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      backendConfigured,
      login,
      register,
      refreshUser,
      logout,
    }),
    [
      backendConfigured,
      isLoading,
      login,
      logout,
      refreshUser,
      register,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
