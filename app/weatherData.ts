import { useCallback, useEffect, useState } from 'react';
import { distance, type LngLat } from '../src/core/geo';
import { freshness } from '../src/core/freshness';
import type { DayWeather } from '../src/core/weather';
import {
  fetchForecast, fetchWarnings, savedForecast, savedWarnings, type Forecast,
} from '../src/data/weather';
import { language } from '../src/i18n';

/** A saved forecast point further than this from the day's route no longer describes it. */
const SAME_PLACE_M = 5000;

/** The saved forecast for a day, or undefined when nothing saved covers that date and place. */
export function forecastFor(saved: Forecast | null, point: LngLat, day: string): DayWeather | undefined {
  if (!saved) return undefined;
  const i = saved.points.findIndex((p) => distance(p, point) < SAME_PLACE_M);
  return saved.days[i]?.find((d) => d.date === day);
}

/** Forecast and warnings, refreshed on opening when what is saved is old or misses these days. */
export function useWeather(trekId: string, days: { date: string; point: LngLat }[]) {
  const [forecast, setForecast] = useState(() => savedForecast(trekId));
  const [warnings, setWarnings] = useState(() => savedWarnings(language));
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const update = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    const results = await Promise.allSettled([
      days.length ? fetchForecast(trekId, days.map((d) => d.point)).then(setForecast) : Promise.resolve(),
      fetchWarnings(language).then(setWarnings),
    ]);
    const errors = results.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []));
    errors.forEach((e) => console.warn('weather', e));
    setFailed(errors.length > 0);
    setBusy(false);
  }, [trekId, days]);

  useEffect(() => {
    const now = Date.now();
    const covered = days.every((d) => forecastFor(forecast, d.point, d.date));
    const current = (fetched?: number) => freshness(fetched ?? null, now) === 'fresh';
    if (!covered || !current(forecast?.fetched) || !current(warnings?.fetched)) update();
  }, [days.length]);

  return { forecast, warnings, failed, busy, update };
}
