import { language } from './index';

const locale = language === 'he' ? 'he-IL' : 'en-GB';

export const date = (d: Date) => d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
export const time = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
export const dateTime = (ms: number) => `${date(new Date(ms))} ${time(new Date(ms))}`;
/** A YYYY-MM-DD day, shown in your language. */
export const dayName = (day: string) => date(new Date(`${day}T12:00:00`));
/** A place's name in your language, if it has one. */
export const placeName = (p: { name?: string; name_en?: string }) => (language === 'he' ? p.name : p.name_en ?? p.name) ?? '';
