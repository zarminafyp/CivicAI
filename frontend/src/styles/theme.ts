export const BRAND_COLORS = {
  // Warm Porcelain + Deep Forest Green + Fresh Emerald + Electric Lime + Soft Sage
  mainBg: '#F7F6F0',
  secondaryBg: '#DFEAE0',
  cardBg: '#FFFFFF',
  surface: '#FFFFFF',
  elevatedBg: '#EFF4EF',
  primaryTeal: '#123B32',
  mutedTeal: '#16866A',
  burgundy: '#B42334',
  deepRed: '#991B2B',
  champagne: '#C9E76A',
  mainText: '#18241F',
  secondaryText: '#747D76',
  border: '#E6E9E2',

  // Semantic aliases used across charts and maps
  primaryAccent: '#16866A',
  secondaryAccent: '#123B32',
  copper: '#16866A',
  copperLight: '#123B32',
  black: '#18241F',
  white: '#FFFFFF',
} as const;

export const SEMANTIC_COLORS = {
  success: '#16866A',
  warning: '#B37A1E',
  danger: '#B42334',
  info: '#123B32',
  neutral: '#747D76',
} as const;

export const CHART_PALETTE = [
  '#123B32',
  '#16866A',
  '#C9E76A',
  '#4E8E78',
  '#B42334',
  '#747D76',
  '#2F6B5C',
  '#94B8A3',
] as const;

export const TYPOGRAPHY = {
  fontDisplay: "'Plus Jakarta Sans', 'Manrope', 'Inter', system-ui, sans-serif",
  fontSans: "'Inter', system-ui, -apple-system, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
} as const;

export const LAYOUT_TOKENS = {
  maxContainerWidth: '1280px',
  navHeight: '76px',
  sidebarWidth: '264px',
  borderRadiusCard: '16px',
  borderRadiusButton: '12px',
} as const;

export const CIVIC_THEME = {
  colors: BRAND_COLORS,
  semantic: SEMANTIC_COLORS,
  chartPalette: CHART_PALETTE,
  typography: TYPOGRAPHY,
  layout: LAYOUT_TOKENS,
} as const;

export type CivicTheme = typeof CIVIC_THEME;
