import { cumulative, distance, snapToLine, type LngLat } from './geo';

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
/** How long your own check of a source is trusted, unless set otherwise. */
export const CHECK_DAYS = 7;

export const isWater = (p: Place) => WATER.includes(p.class) && p.drinkable !== 'no';

export type WaterState = 'flowing' | 'low' | 'dry';
export type Check = { day: string; state: WaterState };
/** Source id to what you last saw there. */
export type Checks = Record<string, Check>;

/** Stored checks, including the older form that kept only the day you saw water. */
export function cleanChecks(stored: Record<string, string | Check> | null): Checks {
  return Object.fromEntries(Object.entries(stored ?? {}).map(([id, v]) =>
    [id, typeof v === 'string' ? { day: v, state: 'flowing' as const } : v]));
}

/** What you saw there, while it is still recent enough to act on. */
export function recentCheck(p: Place, checks: Checks, today: string, trust = CHECK_DAYS): Check | null {
  const seen = checks[p.id];
  if (!seen) return null;
  const age = (Date.parse(today) - Date.parse(seen.day)) / 86_400_000;
  return age >= 0 && age <= trust ? seen : null;
}

/** Water you can plan around: a mapped tap or shop, or a source you recently saw water in. */
export function isReliable(p: Place, checks: Checks, today: string, trust = CHECK_DAYS): boolean {
  if (p.drinkable === 'no') return false;
  const seen = recentCheck(p, checks, today, trust);
  if (seen?.state === 'dry') return false;
  return p.class === 'shop' || (isWater(p) && (TAPS.includes(p.class) || seen !== null));
}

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
export function dryStretch(
  found: Found[], total: number, checks: Checks, today: string, trust = CHECK_DAYS, caches: number[] = [],
): { from: number; to: number } {
  const sources = found.filter((p) => isReliable(p, checks, today, trust)).map((p) => p.along);
  const stops = [0, ...[...sources, ...caches].sort((a, b) => a - b), total];
  let best = { from: 0, to: 0 };
  for (let i = 1; i < stops.length; i++) {
    if (stops[i] - stops[i - 1] > best.to - best.from) best = { from: stops[i - 1], to: stops[i] };
  }
  return best;
}

/** Water worth announcing: not one you recently found dry. */
export const mayHaveWater = (p: Place, checks: Checks, today: string, trust = CHECK_DAYS) =>
  isWater(p) && recentCheck(p, checks, today, trust)?.state !== 'dry';

const HERE_M = 100;
/** The source you are standing at, just behind or just ahead, if any. */
export const sourceHere = (found: Found[], along: number): Found | null =>
  found.filter((p) => isWater(p) && Math.abs(p.along - along) <= HERE_M)
    .sort((a, b) => Math.abs(a.along - along) - Math.abs(b.along - along))[0] ?? null;

export const nextAhead = (found: Found[], along: number, want: (p: Found) => boolean = () => true): Found | null =>
  found.find((p) => p.along > along + 20 && want(p)) ?? null;

/** The nearest place within `reach` metres of a point, for a tap on the map. */
export function nearestPlace(places: Place[], point: LngLat, reach: number): Place | null {
  let best: Place | null = null;
  let bestM = reach;
  for (const p of places) {
    const m = distance(p.point, point);
    if (m <= bestM) [best, bestM] = [p, m];
  }
  return best;
}
