import { getTimes } from 'suncalc';
import type { LngLat } from './geo';

export type Daylight = { sunrise: Date; sunset: Date; dark: Date };

/** Sunrise, sunset and the end of usable light at a place on a given day. */
export function daylight(day: Date, [lng, lat]: LngLat): Daylight {
  // Asked for at noon: late in the evening the library answers for the following day.
  const noon = new Date(day);
  noon.setHours(12, 0, 0, 0);
  const t = getTimes(noon, lat, lng);
  return { sunrise: t.sunrise!, sunset: t.sunset!, dark: t.dusk! };
}

/** Minutes of daylight left on arrival. Negative means you would finish after sunset. */
export function daylightMargin(now: Date, minutesToGo: number, place: LngLat): number {
  return (daylight(now, place).sunset.getTime() - now.getTime()) / 60000 - minutesToGo;
}
