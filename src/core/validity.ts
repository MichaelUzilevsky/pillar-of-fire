/** The hours a warning holds, as the Meteorological Service words them. */
export type Window = { day: string; from: string; until: string };

const PATTERNS = [
  /on (\d{1,2}\/\d{1,2}) from (\d{1,2}) until (\d{1,2})(?![\d/])/g,
  /ב-(\d{1,2}\/\d{1,2}) מ-(\d{1,2}) עד (\d{1,2})(?![\d/])/g,
];

const hour = (text: string) => (Number(text) <= 24 ? `${text.padStart(2, '0')}:00` : null);

/** Null unless the text states exactly one window in the usual form: a wrong time is worse than none. */
export function warningWindow(text: string): Window | null {
  const found = PATTERNS.flatMap((pattern) => [...text.matchAll(pattern)]);
  if (found.length !== 1) return null;
  const [, day, start, end] = found[0];
  const from = hour(start);
  const until = hour(end);
  return from && until ? { day, from, until } : null;
}
