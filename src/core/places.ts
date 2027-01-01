import { cumulative, snapToLine, type LngLat } from './geo';

export type PlaceClass =
  | 'spring' | 'drinking_water' | 'water_tap' | 'well' | 'cistern'
  | 'camp_site' | 'shelter' | 'viewpoint' | 'shop' | 'picnic_site';

export type Place = {
  id: string;
  point: LngLat;
  class: PlaceClass;
  name?: string;
  name_en?: string;
  drinkable?: string;
  intermittent?: string;
  seasonal?: string;
};
/** A place next to the route: how far along it is, and how far off to the side. */
export type Found = Place & { along: number; offset: number };

const WATER: PlaceClass[] = ['spring', 'drinking_water', 'water_tap', 'well', 'cistern'];
const TAPS: PlaceClass[] = ['drinking_water', 'water_tap'];
/** How long your own check of a source is trusted. */
export const CHECK_DAYS = 14;

export const isWater = (p: Place) => WATER.includes(p.class) && p.drinkable !== 'no';

/** Source id to the day (YYYY-MM-DD) you saw water there. */
export type Checks = Record<string, string>;

export function checkedRecently(p: Place, checks: Checks, today: string): boolean {
  const seen = checks[p.id];
  if (!seen) return false;
  const age = (Date.parse(today) - Date.parse(seen)) / 86_400_000;
  return age >= 0 && age <= CHECK_DAYS;
}

/** Water worth planning around: a mapped tap, or any source you checked yourself. */
export const isReliable = (p: Place, checks: Checks, today: string) =>
  isWater(p) && (TAPS.includes(p.class) || checkedRecently(p, checks, today));

/** Every place within `reach` metres of the route, in walking order. */
export function placesAlong(line: LngLat[], places: Place[], reach: number): Found[] {
  if (line.length < 2) return [];
  const cum = cumulative(line);
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of line) {
    w = Math.min(w, x);
    s = Math.min(s, y);
    e = Math.max(e, x);
    n = Math.max(n, y);
  }
  const padY = reach / 111_000;
  const padX = padY / Math.cos((((s + n) / 2) * Math.PI) / 180);
  return places
    .filter((p) => p.point[0] >= w - padX && p.point[0] <= e + padX && p.point[1] >= s - padY && p.point[1] <= n + padY)
    .map((p) => ({ ...p, ...snapToLine(line, cum, p.point)! }))
    .filter((p) => p.offset <= reach)
    .sort((a, b) => a.along - b.along);
}

/** The longest part of the route with no reliable water. */
export function dryStretch(found: Found[], total: number, checks: Checks, today: string): { from: number; to: number } {
  const stops = [0, ...found.filter((p) => isReliable(p, checks, today)).map((p) => p.along), total];
  let best = { from: 0, to: 0 };
  for (let i = 1; i < stops.length; i++) {
    if (stops[i] - stops[i - 1] > best.to - best.from) best = { from: stops[i - 1], to: stops[i] };
  }
  return best;
}

export const nextAhead = (found: Found[], along: number, want: (p: Found) => boolean = () => true): Found | null =>
  found.find((p) => p.along > along + 20 && want(p)) ?? null;
