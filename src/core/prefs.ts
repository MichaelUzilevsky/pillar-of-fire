import { DEFAULT_WALKER, type Walker } from './walktime';

export type Prefs = {
  walker: Walker;
  dayKm: number;
  dayClimb: number;
  litresPerHour: number;
  /** Hardest trail grade the router may use, 1 to 6 (SAC scale). */
  maxDifficulty: number;
  coords: 'itm' | 'wgs';
  mapLabels: 'match' | 'he' | 'en' | 'both';
  theme: 'daylight' | 'auto' | 'night';
  offRouteM: number;
  voice: 'off' | 'critical' | 'all';
  vibrate: boolean;
  sunsetBufferMin: 30 | 45 | 60;
  navMode: NavMode;
  springTrustDays: number;
  zoneWarnM: number;
  /** Adjust the walking estimate from your recorded hikes. */
  calibrate: boolean;
};

export type NavMode = 'normal' | 'balanced' | 'ultra';

export const DEFAULT_PREFS: Prefs = {
  walker: DEFAULT_WALKER, dayKm: 20, dayClimb: 900, litresPerHour: 0.7, maxDifficulty: 4,
  coords: 'itm', mapLabels: 'match', theme: 'daylight', offRouteM: 45, voice: 'all', vibrate: true,
  sunsetBufferMin: 45, navMode: 'normal', springTrustDays: 7, zoneWarnM: 500, calibrate: true,
};

/** Litres per walking hour: winter, spring and autumn, desert heat. */
export const WATER_PRESETS = [0.5, 0.7, 1] as const;

export const RANGES = {
  flatSpeed: { min: 2, max: 7, step: 0.5 },
  packKg: { min: 0, max: 40, step: 1 },
  dayKm: { min: 5, max: 50, step: 1 },
  dayClimb: { min: 200, max: 2500, step: 100 },
  litresPerHour: { min: 0.3, max: 2, step: 0.1 },
  maxDifficulty: { min: 1, max: 6, step: 1 },
  offRouteM: { min: 30, max: 100, step: 5 },
  springTrustDays: { min: 1, max: 14, step: 1 },
  zoneWarnM: { min: 100, max: 2000, step: 100 },
} as const;

const within = (value: unknown, range: { min: number; max: number }, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(range.max, Math.max(range.min, value)) : fallback;

const oneOf = <T>(value: unknown, all: readonly T[], fallback: T): T => (all.includes(value as T) ? (value as T) : fallback);

/** Whatever was stored, made safe to use. */
export function cleanPrefs(stored: Partial<Prefs> | null): Prefs {
  const d = DEFAULT_PREFS;
  const p = stored ?? {};
  return {
    walker: {
      flatSpeed: within(p.walker?.flatSpeed, RANGES.flatSpeed, d.walker.flatSpeed),
      packKg: within(p.walker?.packKg, RANGES.packKg, d.walker.packKg),
      factor: within(p.walker?.factor, { min: 0.5, max: 2.5 }, d.walker.factor),
    },
    dayKm: within(p.dayKm, RANGES.dayKm, d.dayKm),
    dayClimb: within(p.dayClimb, RANGES.dayClimb, d.dayClimb),
    litresPerHour: within(p.litresPerHour, RANGES.litresPerHour, d.litresPerHour),
    maxDifficulty: within(p.maxDifficulty, RANGES.maxDifficulty, d.maxDifficulty),
    coords: oneOf(p.coords, ['itm', 'wgs'], d.coords),
    mapLabels: oneOf(p.mapLabels, ['match', 'he', 'en', 'both'], d.mapLabels),
    theme: oneOf(p.theme, ['daylight', 'auto', 'night'], d.theme),
    offRouteM: within(p.offRouteM, RANGES.offRouteM, d.offRouteM),
    voice: oneOf(p.voice, ['off', 'critical', 'all'], d.voice),
    vibrate: p.vibrate !== false,
    sunsetBufferMin: oneOf(p.sunsetBufferMin, [30, 45, 60], d.sunsetBufferMin),
    navMode: oneOf(p.navMode, ['normal', 'balanced', 'ultra'], d.navMode),
    springTrustDays: within(p.springTrustDays, RANGES.springTrustDays, d.springTrustDays),
    zoneWarnM: within(p.zoneWarnM, RANGES.zoneWarnM, d.zoneWarnM),
    calibrate: p.calibrate !== false,
  };
}
