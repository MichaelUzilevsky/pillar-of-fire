import { describe, expect, it } from 'vitest';
import { distance, type LngLat } from './geo';
import { steady, turn, type Steady } from './position';

const M = 1 / 111195; // one metre of latitude, in degrees
const north = (m: number): LngLat => [35.5, 31.5 + m * M];

function feed(fixes: { m: number; accuracy?: number; at: number; speed?: number }[]): Steady {
  let state: Steady | null = null;
  for (const f of fixes) {
    state = steady(state, { point: north(f.m), accuracy: f.accuracy ?? 10, time: f.at * 1000, speed: f.speed ?? 0 });
  }
  return state!;
}

describe('steady position', () => {
  it('starts at the first fix', () => {
    expect(feed([{ m: 0, at: 0 }]).point).toEqual(north(0));
  });

  it('wanders far less than the raw fixes while standing still', () => {
    const fixes = Array.from({ length: 30 }, (_, i) => ({ m: i % 2 ? 12 : -12, at: i }));
    expect(distance(feed(fixes).point, north(0))).toBeLessThan(6);
  });

  it('keeps up with a walker', () => {
    const fixes = Array.from({ length: 60 }, (_, i) => ({ m: i * 1.4, at: i, speed: 1.4 }));
    expect(distance(feed(fixes).point, north(59 * 1.4))).toBeLessThan(8);
  });

  it('ignores one wild jump', () => {
    const still = Array.from({ length: 10 }, (_, i) => ({ m: 0, at: i }));
    expect(distance(feed([...still, { m: 300, at: 10 }]).point, north(0))).toBeLessThan(1);
  });

  it('follows a move that keeps being reported', () => {
    const still = Array.from({ length: 10 }, (_, i) => ({ m: 0, at: i }));
    const moved = Array.from({ length: 40 }, (_, i) => ({ m: 300, at: 10 + i }));
    expect(distance(feed([...still, ...moved]).point, north(300))).toBeLessThan(20);
  });

  it('barely moves for a much less accurate fix', () => {
    const state = feed([{ m: 0, at: 0, accuracy: 5 }, { m: 50, at: 1, accuracy: 100 }]);
    expect(distance(state.point, north(0))).toBeLessThan(2);
  });

  it('starts afresh after a long gap', () => {
    expect(feed([{ m: 0, at: 0 }, { m: 500, at: 120 }]).point).toEqual(north(500));
  });
});

describe('compass turning', () => {
  it('takes the short way through north', () => {
    const next = turn(350, 10);
    expect(next > 350 || next < 10).toBe(true);
  });

  it('starts at the first reading', () => {
    expect(turn(null, 123)).toBe(123);
  });
});
