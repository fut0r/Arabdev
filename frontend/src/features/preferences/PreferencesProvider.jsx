import { DirectionProvider } from '@base-ui/react/direction-provider';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import i18n, { directionOf, LANGUAGE_STORAGE_KEY, readStoredLanguage } from '@/i18n';
import { applyAppearance, COLOR_MODE_STORAGE_KEY } from '@/theme/theme';
import { APPEARANCE_KEY, normalizeAppearance, readAppearance } from './appearance';

/**
 * @typedef {import('./appearance').AppearancePreferences} Appearance
 * @typedef {import('@/i18n').Language} Language
 * @typedef {import('@/types/api').ThemeMode} Mode
 * @type {import('react').Context<{language:Language, direction:'rtl'|'ltr', systemMode:'dark'|'light', setLanguage:(lang:Language)=>void, mode:Mode, setMode:(mode:Mode)=>void, appearance:Appearance, setAppearance:(patch:Partial<Appearance>)=>void}|null>}
 */
const PreferencesContext = createContext(null);
function readMode() {
  try {
    const saved = localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    /* Storage can be disabled in private windows. */
  }
  return 'system';
}

export function PreferencesProvider({ children }) {
  const [language, setLanguage] = useState(readStoredLanguage);
  const [appearance, update] = useState(readAppearance);
  const [mode, setMode] = useState(readMode);
  const [media] = useState(() => matchMedia('(prefers-color-scheme: dark)'));
  const [systemMode, setSystemMode] = useState(() => (media.matches ? 'dark' : 'light'));
  const direction = directionOf(language);
  const setAppearance = useCallback((patch) => update((current) => normalizeAppearance({ ...current, ...patch })), []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = direction;
    if (i18n.language !== language) void i18n.changeLanguage(language);
    applyAppearance(root, appearance, mode === 'system' ? systemMode : mode);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
      localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
    } catch {
      /* Settings still apply during the current visit. */
    }
  }, [appearance, direction, language, mode, systemMode]);
  useEffect(() => {
    const sync = (event) => {
      if (event.key === APPEARANCE_KEY) update(readAppearance());
      if (event.key === COLOR_MODE_STORAGE_KEY) setMode(readMode());
      if (event.key === LANGUAGE_STORAGE_KEY) setLanguage(readStoredLanguage());
    };
    const onSystemChange = () => setSystemMode(media.matches ? 'dark' : 'light');
    window.addEventListener('storage', sync);
    media.addEventListener('change', onSystemChange);
    return () => {
      window.removeEventListener('storage', sync);
      media.removeEventListener('change', onSystemChange);
    };
  }, [media]);
  const value = useMemo(
    () => ({ language, direction, setLanguage, appearance, setAppearance, mode, setMode, systemMode }),
    [language, direction, appearance, setAppearance, mode, systemMode],
  );
  return (
    <PreferencesContext.Provider value={value}>
      <DirectionProvider direction={direction}>{children}</DirectionProvider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences must be used inside PreferencesProvider');
  return context;
}
