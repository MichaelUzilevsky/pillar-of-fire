import { DMSans_400Regular, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import {
  IBMPlexSansHebrew_400Regular, IBMPlexSansHebrew_600SemiBold, IBMPlexSansHebrew_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-hebrew';
import { PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { language } from '../src/i18n';

const hebrew = language === 'he';

/**
 * Each weight is its own font file, so styles name a family and never set `fontWeight`.
 * Numbers use Plus Jakarta Sans in English because DM Sans digits are not all one width.
 */
export const F = hebrew ? {
  body: 'IBMPlexSansHebrew_400Regular', semi: 'IBMPlexSansHebrew_600SemiBold', bold: 'IBMPlexSansHebrew_700Bold',
  display: 'IBMPlexSansHebrew_700Bold', number: 'IBMPlexSansHebrew_600SemiBold',
} : {
  body: 'DMSans_400Regular', semi: 'DMSans_600SemiBold', bold: 'DMSans_700Bold',
  display: 'PlusJakartaSans_700Bold', number: 'PlusJakartaSans_600SemiBold',
};

/** Hebrew letters read smaller than Latin ones, so button and tab text gets one more point. */
export const optical = (size: number) => (hebrew ? size + 1 : size);

/** False until the fonts are ready. If they can't load, the screens still open in the system font. */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    DMSans_400Regular, DMSans_600SemiBold, DMSans_700Bold,
    PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold,
    IBMPlexSansHebrew_400Regular, IBMPlexSansHebrew_600SemiBold, IBMPlexSansHebrew_700Bold,
  });
  useEffect(() => {
    if (error) console.warn('fonts', error);
  }, [error]);
  return loaded || !!error;
}
