import { createContext, useContext, useMemo } from 'react';
import type { EditorialThemeMode } from '../theme/themeConfig';

export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'im_theme_mode';

export interface ThemeContextValue {
  preference: ThemePreference;
  resolvedMode: EditorialThemeMode;
  setPreference: (pref: ThemePreference) => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  preference: 'light',
  resolvedMode: 'light',
  setPreference: () => {},
});

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function useThemePreference(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function useRechartsTheme() {
  const { resolvedMode } = useThemePreference();
  const isDark = resolvedMode === 'dark';

  return useMemo(
    () => ({
      isDark,
      gridStroke: isDark ? '#312647' : '#E5E1DA',
      axisStroke: isDark ? '#463764' : '#CEC7BC',
      axisTick: isDark ? '#B8B0C8' : '#5E586E',
      tooltipBg: isDark ? '#1D152C' : '#FFFFFF',
      tooltipBorder: isDark ? '#433266' : '#E5E1DA',
      tooltipText: isDark ? '#F3F0F8' : '#242131',
      primarySeries: isDark ? '#B6A0E5' : '#6D28D9',
      secondarySeries: isDark ? '#4ADE80' : '#216B50',
      tertiarySeries: isDark ? '#60A5FA' : '#1D4ED8',
    }),
    [isDark]
  );
}
