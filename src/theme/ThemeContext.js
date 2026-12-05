import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import RawAsyncStorage from '@react-native-async-storage/async-storage';
import { THEMES, THEME_LIST, DEFAULT_THEME_ID } from './themes';

const AsyncStorage = RawAsyncStorage?.default || RawAsyncStorage;
export const THEME_STORAGE_KEY = 'playcycle_theme';

const ThemeContext = createContext({
  theme: THEMES[DEFAULT_THEME_ID],
  themeId: DEFAULT_THEME_ID,
  setThemeId: () => {},
  themes: THEME_LIST,
  fontsReady: false,
});

// fontsReady: when custom fonts failed to load we drop fontFamily so text
// falls back to the system font instead of rendering invisibly.
export function ThemeProvider({ children, fontsReady = true }) {
  const [themeId, setThemeIdState] = useState(DEFAULT_THEME_ID);

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (saved && THEMES[saved]) setThemeIdState(saved);
      })
      .catch(() => {});
  }, []);

  const setThemeId = useCallback((id) => {
    if (!THEMES[id]) return;
    setThemeIdState(id);
    AsyncStorage.setItem(THEME_STORAGE_KEY, id).catch(() => {});
  }, []);

  const theme = useMemo(() => {
    const base = THEMES[themeId] || THEMES[DEFAULT_THEME_ID];
    if (fontsReady) return base;
    const fonts = Object.fromEntries(Object.keys(base.fonts).map((k) => [k, undefined]));
    return { ...base, fonts };
  }, [themeId, fontsReady]);

  const value = useMemo(
    () => ({ theme, themeId, setThemeId, themes: THEME_LIST, fontsReady }),
    [theme, themeId, setThemeId, fontsReady]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useThemeContext = () => useContext(ThemeContext);
export const useTheme = () => useContext(ThemeContext).theme;

// Build a StyleSheet from the active theme; recomputed only when the theme changes.
export function useThemedStyles(makeStyles) {
  const theme = useTheme();
  return useMemo(() => makeStyles(theme), [theme, makeStyles]);
}

// Text style helpers so screens share one typographic scale.
export const textStyles = (t) => ({
  display: {
    fontFamily: t.fonts.display,
    fontSize: t.type.display.size,
    letterSpacing: t.type.display.letterSpacing,
    color: t.colors.text,
    ...(t.fonts.display ? null : { fontWeight: '900' }),
  },
  title: {
    fontFamily: t.fonts.heading,
    fontSize: t.type.title.size,
    letterSpacing: t.type.title.letterSpacing,
    color: t.colors.text,
    ...(t.fonts.heading ? null : { fontWeight: '700' }),
  },
  section: {
    fontFamily: t.fonts.heading,
    fontSize: t.type.section.size,
    letterSpacing: t.type.section.letterSpacing,
    textTransform: 'uppercase',
    color: t.colors.primary,
    ...(t.fonts.heading ? null : { fontWeight: '700' }),
  },
  body: { fontFamily: t.fonts.body, fontSize: t.type.body.size, color: t.colors.text },
  bodySemi: {
    fontFamily: t.fonts.bodySemi,
    fontSize: t.type.body.size,
    color: t.colors.text,
    ...(t.fonts.bodySemi ? null : { fontWeight: '600' }),
  },
  bodyBold: {
    fontFamily: t.fonts.bodyBold,
    fontSize: t.type.body.size,
    color: t.colors.text,
    ...(t.fonts.bodyBold ? null : { fontWeight: '700' }),
  },
  small: { fontFamily: t.fonts.body, fontSize: t.type.small.size, color: t.colors.textSecondary },
  smallSemi: {
    fontFamily: t.fonts.bodySemi,
    fontSize: t.type.small.size,
    color: t.colors.textSecondary,
    ...(t.fonts.bodySemi ? null : { fontWeight: '600' }),
  },
  tiny: { fontFamily: t.fonts.body, fontSize: t.type.tiny.size, color: t.colors.textMuted },
});
