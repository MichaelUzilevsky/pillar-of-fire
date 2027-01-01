import { bearing, cumulative, distance, pointAt, type LngLat } from './geo';

/** A short dead end the route walks into and straight back out of, usually a mis-tapped point. */
export type Spur = { at: number; metres: number; tip: LngLat };

const STEP_M = 5;
// The router retraces its own geometry exactly; two arms of a switchback do not.
const SAME_M = 1;
const MIN_M = 10;
const MAX_M = 100;

const turnsBack = (a: LngLat, b: LngLat, c: LngLat) => {
  const turn = Math.abs(bearing(a, b) - bearing(b, c));
  return Math.min(turn, 360 - turn) > 160;
};

export function findSpurs(line: LngLat[]): Spur[] {
  if (line.length < 3) return [];
  const cum = cumulative(line);
  const total = cum[cum.length - 1];
  const spurs: Spur[] = [];
  for (let i = 1; i < line.length - 1; i++) {
    if (!turnsBack(line[i - 1], line[i], line[i + 1])) continue;
    // Walk away from the turn both ways for as long as the two sides stay together.
    const reach = Math.min(cum[i], total - cum[i], MAX_M + STEP_M);
    let metres = 0;
    for (let d = STEP_M; d <= reach; d += STEP_M) {
      if (distance(pointAt(line, cum, cum[i] - d), pointAt(line, cum, cum[i] + d)) > SAME_M) break;
      metres = d;
    }
    if (metres >= MIN_M && metres <= MAX_M) spurs.push({ at: cum[i], metres, tip: line[i] });
  }
  return spurs;
}
