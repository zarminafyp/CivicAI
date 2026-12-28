import { useContext } from 'react';
import { ThemeContext } from '@/context';
import type { CivicTheme } from '@/styles';

/**
 * Returns the central CivicAI theme tokens.
 */
export function useTheme(): CivicTheme {
  return useContext(ThemeContext);
}
