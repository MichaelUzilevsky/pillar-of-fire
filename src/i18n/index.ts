import { reloadAppAsync } from 'expo';
import { getLocales } from 'expo-localization';
import { I18nManager } from 'react-native';
import { pickLanguage, type Language } from '../core/language';
import { load, save } from '../data/db';
import { en, he, type Strings } from './strings';

export const language = pickLanguage(load<Language>('language'), getLocales()[0]?.languageCode);
export const speechLanguage = language === 'he' ? 'he-IL' : 'en-US';
export const t: Strings = language === 'he' ? he : en;

/** Saves the choice and restarts the screens, so text and layout direction change together. */
export async function chooseLanguage(next: Language): Promise<void> {
  save('language', next);
  I18nManager.allowRTL(next === 'he');
  I18nManager.forceRTL(next === 'he');
  await reloadAppAsync();
}
