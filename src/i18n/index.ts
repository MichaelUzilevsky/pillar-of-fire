import { getLocales } from 'expo-localization';
import { en, he, type Strings } from './strings';

const code = getLocales()[0]?.languageCode;
export const language: 'he' | 'en' = code === 'he' || code === 'iw' ? 'he' : 'en';
export const speechLanguage = language === 'he' ? 'he-IL' : 'en-US';
export const t: Strings = language === 'he' ? he : en;
