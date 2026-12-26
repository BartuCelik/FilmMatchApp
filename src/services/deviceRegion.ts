import { getCalendars, getLocales } from 'expo-localization';

export const DEFAULT_REGION = 'TR';

/**
 * Country of this phone (ISO 3166, e.g. 'DE').
 * shortcut: Android only knows the country of the language, so "English (United States)" means US
 * everywhere but in Turkey, which has its own time zone; let people choose if that is not enough.
 */
export const deviceRegion = () => {
  if (getCalendars()[0]?.timeZone === 'Europe/Istanbul') return 'TR';
  const region = getLocales()[0]?.regionCode;
  // Some locales name a whole area, such as '419' for Latin America.
  return region && /^[A-Z]{2}$/.test(region) ? region : DEFAULT_REGION;
};
