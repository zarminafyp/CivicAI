import type { ReactNode } from 'react';
import { CIVIC_THEME } from '@/styles';
import { ThemeContext } from './theme.context';

interface ThemeProviderProps {
  children: ReactNode;
}

/**
 * Exposes the central CivicAI theme configuration throughout the component tree.
 */
export function ThemeProvider({ children }: ThemeProviderProps) {
  return <ThemeContext.Provider value={CIVIC_THEME}>{children}</ThemeContext.Provider>;
}
