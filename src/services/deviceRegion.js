import { getLocales } from 'expo-localization';

export const DEFAULT_REGION = 'TR';

/** Country set on this phone (ISO 3166, e.g. 'DE'). */
export const deviceRegion = () => getLocales()[0]?.regionCode ?? DEFAULT_REGION;
