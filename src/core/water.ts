import type { Found } from './places';
import type { Cache } from './trek';
import { cumulative, snapToLine, type LngLat } from './geo';

/** Where confirmed caches sit along the route. A planned one is not water yet. */
export function cacheStops(line: LngLat[], caches: Cache[], reach: number): number[] {
  if (line.length < 2) return [];
  const cum = cumulative(line);
  return caches
    .filter((c) => c.confirmed)
    .map((c) => snapToLine(line, cum, c.point)!)
    .filter((s) => s.offset <= reach)
    .map((s) => s.along)
    .sort((a, b) => a - b);
}

/** Litres to carry over a stretch, rounded up to the next half litre. */
export const litresFor = (minutes: number, perHour: number) => Math.ceil((minutes / 60) * perHour * 2) / 2;

export type Mark = { along: number; sure: boolean };

/** Every source along the route, for a bar that shows sure ones solid and unverified ones hollow. */
export const waterMarks = (found: Found[], sure: (p: Found) => boolean, water: (p: Found) => boolean): Mark[] =>
  found.filter((p) => sure(p) || water(p)).map((p) => ({ along: p.along, sure: sure(p) }));

/** The longest part of one stretch of route, such as a day, with no counted source. */
export function dryBetween(sources: number[], from: number, to: number): { from: number; to: number } {
  const stops = [from, ...sources.filter((s) => s > from && s < to).sort((a, b) => a - b), to];
  let best = { from, to: from };
  for (let i = 1; i < stops.length; i++) {
    if (stops[i] - stops[i - 1] > best.to - best.from) best = { from: stops[i - 1], to: stops[i] };
  }
  return best;
}
