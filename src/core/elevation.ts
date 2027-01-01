export type Profile = { at: number[]; height: number[] };
export type ClimbStats = { climb: number; descent: number; highest: number; lowest: number; steepest: number };

/** Terrain data is 30 m, so single samples are noisy. Average over neighbours before adding up. */
export function smoothHeights(height: number[], radius = 1): number[] {
  return height.map((_, i) => {
    const r = Math.min(radius, i, height.length - 1 - i); // keep both ends exact
    let sum = 0;
    for (let j = i - r; j <= i + r; j++) sum += height[j];
    return sum / (2 * r + 1);
  });
}

/** Total climb and descent. Rises and falls smaller than `threshold` metres are treated as noise. */
export function climbAndDescent(height: number[], threshold = 5): { climb: number; descent: number } {
  let climb = 0;
  let descent = 0;
  if (!height.length) return { climb, descent };
  let low = height[0];
  let high = height[0];
  let direction = 0;
  for (const h of height) {
    if (direction >= 0) {
      if (h > high) high = h;
      if (direction === 0 && h < low) low = h;
      if (direction === 0 && high - low >= threshold) direction = h === high ? 1 : -1;
      else if (direction === 1 && high - h >= threshold) {
        climb += high - low;
        low = h;
        direction = -1;
      }
    } else {
      if (h < low) low = h;
      if (h - low >= threshold) {
        descent += high - low;
        high = h;
        direction = 1;
      }
    }
  }
  if (direction === 1) climb += high - low;
  if (direction === -1) descent += high - low;
  return { climb, descent };
}

export function climbStats(p: Profile): ClimbStats {
  const h = smoothHeights(p.height);
  let steepest = 0;
  // Slope over at least 90 m: anything shorter is below what 30 m data can show.
  let j = 0;
  for (let i = 1; i < h.length; i++) {
    while (p.at[i] - p.at[j + 1] >= 90) j++;
    const run = p.at[i] - p.at[j];
    if (run >= 90) steepest = Math.max(steepest, Math.abs(h[i] - h[j]) / run);
  }
  return {
    ...climbAndDescent(h),
    highest: h.reduce((a, b) => Math.max(a, b), -Infinity),
    lowest: h.reduce((a, b) => Math.min(a, b), Infinity),
    steepest: steepest * 100,
  };
}

/** Height at a distance along the route. */
export function heightAt(p: Profile, along: number): number {
  const n = p.at.length;
  if (along <= p.at[0]) return p.height[0];
  if (along >= p.at[n - 1]) return p.height[n - 1];
  const i = p.at.findIndex((d) => d > along);
  const t = (along - p.at[i - 1]) / (p.at[i] - p.at[i - 1]);
  return p.height[i - 1] + (p.height[i] - p.height[i - 1]) * t;
}

/** The part of a profile from `along` to the end. */
export function remainingProfile(p: Profile, along: number): Profile {
  const i = p.at.findIndex((d) => d > along);
  if (i < 0) return { at: [along], height: [p.height[p.height.length - 1]] };
  return { at: [along, ...p.at.slice(i)], height: [heightAt(p, along), ...p.height.slice(i)] };
}

export type Grade = 'gentle' | 'steep' | 'very-steep';
/** The grade between two distances, in percent, signed: positive is uphill. */
export function gradeAt(p: Profile, along: number, span = 45): number {
  const total = p.at[p.at.length - 1];
  const from = Math.max(0, along - span);
  const to = Math.min(total, along + span);
  return to > from ? ((heightAt(p, to) - heightAt(p, from)) / (to - from)) * 100 : 0;
}
export const gradeClass = (percent: number): Grade =>
  (Math.abs(percent) >= 25 ? 'very-steep' : Math.abs(percent) >= 12 ? 'steep' : 'gentle');
