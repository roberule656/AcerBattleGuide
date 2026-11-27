export type ThemeMode = 'field_daylight' | 'tactical_dark';

export interface ThemePalette {
  mode: ThemeMode;
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  primary: string;
  primaryText: string;
  accentCrimson: string;
  accentAmber: string;
  success: string;
  danger: string;
  warning: string;
}

export const THEME_PALETTES: Record<ThemeMode, ThemePalette> = {
  field_daylight: {
    mode: 'field_daylight',
    background: '#F7F6F1',
    surface: '#FFFFFF',
    surfaceMuted: '#EFECE3',
    border: '#D6D2C4',
    textPrimary: '#1A211E',
    textSecondary: '#4E5A54',
    primary: '#2E5A3E',
    primaryText: '#FFFFFF',
    accentCrimson: '#C83E2B',
    accentAmber: '#B9770E',
    success: '#1E7E4A',
    danger: '#C93B3B',
    warning: '#B9770E',
  },
  tactical_dark: {
    mode: 'tactical_dark',
    background: '#111614',
    surface: '#1B221F',
    surfaceMuted: '#242D29',
    border: '#34413B',
    textPrimary: '#EFF2EF',
    textSecondary: '#A8B5AE',
    primary: '#4FA36B',
    primaryText: '#0E1511',
    accentCrimson: '#E05A47',
    accentAmber: '#E08E26',
    success: '#3EA86B',
    danger: '#E05A47',
    warning: '#E08E26',
  },
};

export const UNOFFICIAL_DISCLAIMER =
  'Unofficial, unclassified CAF study aid only. Official CAF publications and instructors always supersede this app.';
