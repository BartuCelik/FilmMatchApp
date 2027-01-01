import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { STRINGS } from '../i18n/strings';
import type { Locale } from '../i18n/strings';

const STORAGE_LOCALE = '@filmmatch/locale';
export const SUPPORTED_LOCALES = Object.keys(STRINGS);

const isLocale = (value?: string | null): value is Locale =>
  value != null && SUPPORTED_LOCALES.includes(value);

interface AppPreferences {
  locale: Locale;
  /** Ignores a language the app has no texts for. */
  setLocale: (next: string) => void;
}

const AppPreferencesContext = createContext<AppPreferences | null>(null);

/** The language of the phone until the person chooses one in the app; English if it has no texts. */
const deviceLocale = () => {
  const language = getLocales()[0]?.languageCode;
  return isLocale(language) ? language : 'en';
};

export function AppPreferencesProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(deviceLocale);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_LOCALE)
      .then((savedLocale) => {
        if (!cancelled && isLocale(savedLocale)) setLocaleState(savedLocale);
      })
      // The app is usable in the language of the phone too.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback((next: string) => {
    if (!isLocale(next)) return;
    setLocaleState(next);
    AsyncStorage.setItem(STORAGE_LOCALE, next).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({
      locale,
      setLocale,
    }),
    [locale, setLocale],
  );

  return <AppPreferencesContext.Provider value={value}>{children}</AppPreferencesContext.Provider>;
}

export function useAppPreferences() {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error('useAppPreferences must be used within AppPreferencesProvider');
  }
  return ctx;
}
