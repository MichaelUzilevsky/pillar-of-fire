import { DEFAULT_WALKER, type Walker } from './walktime';

export type Prefs = {
  walker: Walker;
  dayKm: number;
  dayClimb: number;
  litresPerHour: number;
  /** Hardest trail grade the router may use, 1 to 6 (SAC scale). */
  maxDifficulty: number;
  batterySaver: boolean;
};

export const DEFAULT_PREFS: Prefs = {
  walker: DEFAULT_WALKER, dayKm: 20, dayClimb: 900, litresPerHour: 0.75, maxDifficulty: 4, batterySaver: false,
};

export const RANGES = {
  flatSpeed: { min: 2, max: 7, step: 0.5 },
  packKg: { min: 0, max: 40, step: 1 },
  dayKm: { min: 5, max: 50, step: 1 },
  dayClimb: { min: 200, max: 2500, step: 100 },
  litresPerHour: { min: 0.25, max: 2, step: 0.25 },
  maxDifficulty: { min: 1, max: 6, step: 1 },
} as const;

const within = (value: unknown, range: { min: number; max: number }, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(range.max, Math.max(range.min, value)) : fallback;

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
    batterySaver: p.batterySaver === true,
  };
}
