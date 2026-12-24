import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { STRINGS } from '../i18n/strings';

const STORAGE_LOCALE = '@filmmatch/locale';
export const SUPPORTED_LOCALES = Object.keys(STRINGS);

const AppPreferencesContext = createContext(null);

/** The language of the phone until the person chooses one in the app; English if it has no texts. */
const deviceLocale = () => {
  const language = getLocales()[0]?.languageCode;
  return SUPPORTED_LOCALES.includes(language) ? language : 'en';
};

export function AppPreferencesProvider({ children }) {
  const [locale, setLocaleState] = useState(deviceLocale);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_LOCALE)
      .then((savedLocale) => {
        if (!cancelled && SUPPORTED_LOCALES.includes(savedLocale)) setLocaleState(savedLocale);
      })
      // The app is usable in the language of the phone too.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback((next) => {
    if (!SUPPORTED_LOCALES.includes(next)) return;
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
