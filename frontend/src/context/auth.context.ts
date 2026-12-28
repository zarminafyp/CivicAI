import { createContext } from 'react';
import type { AuthUser, LoginRequest, RegisterRequest } from '@/types';

export interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  backendConfigured: boolean;
  login: (payload: LoginRequest) => Promise<AuthUser>;
  register: (payload: RegisterRequest) => Promise<AuthUser>;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
