import { distance, type LngLat } from './geo';

export type Reading = { point: LngLat; accuracy: number; time: number; speed: number };
export type Steady = { point: LngLat; variance: number; time: number };

const STALE_MS = 30_000;
const MIN_DRIFT = 1.5; // m/s the position may drift by while apparently standing
const MIN_ACCURACY_M = 3;
const JUMP_SIGMAS = 3;
const TURN_SHARE = 0.25;

/**
 * Where to draw the walker: a one-state Kalman filter over GPS readings.
 *
 * Each reading pulls the position as far as its accuracy deserves. A jump too large to be real
 * is ignored; if it keeps being reported the last accepted time ages out and it is taken.
 */
export function steady(prev: Steady | null, fix: Reading): Steady {
  const accuracy = Math.max(MIN_ACCURACY_M, fix.accuracy);
  const fresh = { point: fix.point, variance: accuracy ** 2, time: fix.time };
  if (!prev || fix.time - prev.time > STALE_MS) return fresh;

  const seconds = Math.max(0, (fix.time - prev.time) / 1000);
  const drift = Math.max(MIN_DRIFT, fix.speed > 0 ? fix.speed * 2 + 1 : 0);
  const variance = prev.variance + drift ** 2 * seconds;
  const reach = JUMP_SIGMAS * (accuracy + Math.sqrt(prev.variance)) + drift * seconds;
  if (distance(prev.point, fix.point) > reach) return prev;

  const share = variance / (variance + accuracy ** 2);
  return {
    point: [
      prev.point[0] + share * (fix.point[0] - prev.point[0]),
      prev.point[1] + share * (fix.point[1] - prev.point[1]),
    ],
    variance: (1 - share) * variance,
    time: fix.time,
  };
}

/** Eases a compass bearing towards a new reading, the short way round. */
export function turn(prev: number | null, next: number): number {
  if (prev === null) return next;
  const change = ((next - prev + 540) % 360) - 180;
  return (prev + change * TURN_SHARE + 360) % 360;
}
