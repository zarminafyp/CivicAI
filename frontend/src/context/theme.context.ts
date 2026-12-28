import { createContext } from 'react';
import { CIVIC_THEME, type CivicTheme } from '@/styles';

export const ThemeContext = createContext<CivicTheme>(CIVIC_THEME);
