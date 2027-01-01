import { XMLParser } from 'fast-xml-parser';

export type DayWeather = {
  date: string;
  /** Null wherever the forecast has no value. Never read as zero. */
  high: number | null;
  low: number | null;
  feels: number | null;
  rainMm: number | null;
  rainChance: number | null;
  wind: number | null;
};
export type Warning = { title: string; text: string };
export type WarningFeed = { published: number | null; items: Warning[] };

export const STALE_MS = 12 * 3_600_000;
export const isStale = (fetched: number, now: number) => now - fetched > STALE_MS;

const pad = (n: number) => String(n).padStart(2, '0');
/** The calendar day on this phone, as YYYY-MM-DD. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

type Daily = Record<string, (number | null)[]> & { time: string[] };

/** Reads an Open-Meteo answer: one list of days for each place asked about. */
export function parseForecast(answer: unknown): DayWeather[][] {
  const places = (Array.isArray(answer) ? answer : [answer]) as { daily?: Daily }[];
  return places.map((place) => {
    const d = place?.daily;
    if (!d?.time) throw new Error('bad-forecast');
    return d.time.map((date, i) => ({
      date,
      high: d.temperature_2m_max[i] ?? null,
      low: d.temperature_2m_min[i] ?? null,
      feels: d.apparent_temperature_max[i] ?? null,
      rainMm: d.precipitation_sum[i] ?? null,
      rainChance: d.precipitation_probability_max[i] ?? null,
      wind: d.wind_speed_10m_max[i] ?? null,
    }));
  });
}

/** The Hebrew feed is sent as plain ASCII, with every letter written as its character number. */
const character = (code: string, hex: string | undefined, decimal: string | undefined): string => {
  const point = parseInt(hex ?? decimal!, hex ? 16 : 10);
  return point <= 0x10ffff ? String.fromCodePoint(point) : code;
};

const plain = (html: string) => html
  .replace(/<[^>]*>/g, ' ')
  .replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, character)
  .replace(/\s+/g, ' ')
  .trim();

/** Reads the Israel Meteorological Service warnings feed. Throws when it isn't a feed at all. */
export function parseWarnings(xml: string): WarningFeed {
  const doc = new XMLParser({ parseTagValue: false }).parse(xml);
  const channel = doc?.rss?.channel;
  if (channel === undefined) throw new Error('bad-feed');
  const items = channel.item === undefined ? [] : Array.isArray(channel.item) ? channel.item : [channel.item];
  const published = Date.parse(channel.lastBuildDate ?? '');
  return {
    published: Number.isFinite(published) ? published : null,
    items: items.map((i: { title?: string; description?: string }) => ({
      title: plain(String(i.title ?? '')),
      text: plain(String(i.description ?? '')),
    })),
  };
}
