export type Language = 'en' | 'he';

/** The chosen language, or the phone's until one has been chosen. */
export function pickLanguage(chosen: Language | null, phone: string | null | undefined): Language {
  return chosen ?? (phone === 'he' || phone === 'iw' ? 'he' : 'en');
}
