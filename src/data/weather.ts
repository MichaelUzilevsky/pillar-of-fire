import type { LngLat } from '../core/geo';
import { parseForecast, parseWarnings, type DayWeather, type WarningFeed } from '../core/weather';
import { load, save } from './db';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const WARNINGS = 'https://ims.gov.il/sites/default/files/ims_data/rss/alert/rssAlert_general_country';
const DAILY = [
  'temperature_2m_max', 'temperature_2m_min', 'apparent_temperature_max',
  'precipitation_sum', 'precipitation_probability_max', 'wind_speed_10m_max',
].join(',');
const TIMEOUT_MS = 15_000;

/** What was last fetched, and when. Kept so it can still be read on the trail, marked with its age. */
export type Forecast = { fetched: number; points: LngLat[]; days: DayWeather[][] };
export type Warnings = WarningFeed & { fetched: number };

async function get(url: string): Promise<string> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: abort.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
    return await r.text();
  } finally {
    clearTimeout(timer);
  }
}

export const savedForecast = (trek: string) => load<Forecast>(`forecast:${trek}`);

/** The forecast at one point for each day of the trek. */
export async function fetchForecast(trek: string, points: LngLat[]): Promise<Forecast> {
  const at = (i: 0 | 1) => points.map((p) => p[i].toFixed(3)).join(',');
  const url = `${FORECAST}?latitude=${at(1)}&longitude=${at(0)}&daily=${DAILY}&timezone=Asia%2FJerusalem&forecast_days=16`;
  const forecast = { fetched: Date.now(), points, days: parseForecast(JSON.parse(await get(url))) };
  save(`forecast:${trek}`, forecast);
  return forecast;
}

export const savedWarnings = (language: 'he' | 'en') => load<Warnings>(`warnings:${language}`);

/** Official warnings from the Israel Meteorological Service, for the whole country. */
export async function fetchWarnings(language: 'he' | 'en'): Promise<Warnings> {
  const warnings = { fetched: Date.now(), ...parseWarnings(await get(`${WARNINGS}_${language}.xml`)) };
  save(`warnings:${language}`, warnings);
  return warnings;
}
