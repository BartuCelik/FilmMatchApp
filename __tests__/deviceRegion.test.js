import { getCalendars, getLocales } from 'expo-localization';
import { deviceRegion } from '../src/services/deviceRegion';

it.each([
  ['the country of the phone', 'DE', 'Europe/Berlin', 'DE'],
  ['Turkey for an English (US) phone in Turkey', 'US', 'Europe/Istanbul', 'TR'],
  ['the default when the locale names an area', '419', 'America/Bogota', 'TR'],
  ['the default when the country is unknown', null, null, 'TR'],
])('is %s', (_name, regionCode, timeZone, expected) => {
  getLocales.mockReturnValueOnce([{ languageCode: 'en', regionCode }]);
  getCalendars.mockReturnValueOnce([{ timeZone }]);

  expect(deviceRegion()).toBe(expected);
});
