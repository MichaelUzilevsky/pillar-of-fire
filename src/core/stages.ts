import { climbAndDescent, heightAt, smoothHeights, type Profile } from './elevation';
import type { Found } from './places';
import { walkingMinutes, type Walker } from './walktime';

export type Limits = { km: number; climb: number };
export type Day = {
  from: number;
  to: number;
  metres: number;
  climb: number;
  descent: number;
  minutes: number;
  /** The campsite the day ends at, if one is mapped there. */
  camp: Found | null;
};

const CAMP_NEAR_M = 300;

/** The part of a profile between two distances along it. */
export function sliceProfile(p: Profile, from: number, to: number): Profile {
  const inside = p.at.flatMap((d, i) => (d > from && d < to ? [i] : []));
  return {
    at: [from, ...inside.map((i) => p.at[i]), to],
    height: [heightAt(p, from), ...inside.map((i) => p.height[i]), heightAt(p, to)],
  };
}

/** Where today ends: the next day end still ahead, or the end of the route. */
export const todayEnd = (dayEnds: number[] | undefined, along: number, total: number) =>
  dayEnds?.find((end) => end > along + 30) ?? total;

/** The furthest you can get from `from` within both daily limits. */
function reach(p: Profile, heights: number[], from: number, limits: Limits): number {
  const total = p.at[p.at.length - 1];
  const furthest = Math.min(total, from + limits.km * 1000);
  const first = p.at.findIndex((d) => d > from);
  const walked = [heights[Math.max(0, first - 1)]];
  let last = from;
  for (let i = first; i >= 0 && i < p.at.length && p.at[i] <= furthest; i++) {
    walked.push(heights[i]);
    // Always move at least one step, so a single very steep sample can't stall the split.
    if (climbAndDescent(walked).climb > limits.climb && last > from) return last;
    last = p.at[i];
  }
  return furthest;
}

function day(p: Profile, walker: Walker, from: number, to: number, camps: Found[]): Day {
  const part = sliceProfile(p, from, to);
  const camp = camps.find((c) => Math.abs(c.along - to) <= CAMP_NEAR_M) ?? null;
  return {
    from, to, metres: to - from, camp,
    ...climbAndDescent(smoothHeights(part.height)),
    minutes: walkingMinutes(part, walker),
  };
}

/**
 * Split a route into days. With `stops` (distances along the route) you decide where the nights are.
 * Otherwise each day goes as far as the limits allow, ending earlier at a campsite if one lies in
 * the second half of that reach.
 */
export function splitDays(p: Profile, walker: Walker, limits: Limits, camps: Found[], stops: number[] = []): Day[] {
  const total = p.at[p.at.length - 1] ?? 0;
  if (total <= 0) return [];
  const chosen = [...new Set(stops.filter((s) => s > 0 && s < total))].sort((a, b) => a - b);
  if (chosen.length) {
    const edges = [0, ...chosen, total];
    return edges.slice(1).map((to, i) => day(p, walker, edges[i], to, camps));
  }
  const heights = smoothHeights(p.height);
  const out: Day[] = [];
  let from = 0;
  while (total - from > 1) {
    const far = reach(p, heights, from, limits);
    const camp = far < total
      ? camps.filter((c) => c.along >= from + (far - from) / 2 && c.along <= far).at(-1)
      : undefined;
    const to = camp?.along ?? far;
    out.push(day(p, walker, from, to, camps));
    from = to;
  }
  return out;
}
