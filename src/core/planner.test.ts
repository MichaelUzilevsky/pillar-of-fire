import { describe, expect, it } from 'vitest';
import { insertAlong, removePoint, reorderPoint } from './edit';
import { levelOf } from './difficulty';
import { lineLength, type LngLat } from './geo';
import { nextDetent } from './sheet';
import { findSpurs } from './spurs';
import { trekLine, type Plan } from './trek';
import { wayTypes } from './waytypes';

/** A point so many metres east and north of a spot in the Negev. */
const at = (east: number, north = 0): LngLat => [35 + east / 95_000, 31 + north / 111_200];
const straight = async (from: LngLat, to: LngLat) => [from, to];
const a = at(0), b = at(1000), c = at(2000), d = at(3000);
const plan: Plan = { points: [a, b, c], segments: [[a, b], [b, c]], off: [false, false] };

describe('editing waypoints', () => {
  it('inserts into the leg nearest to the tap', async () => {
    const next = await insertAlong(plan, at(1500, 100), straight);
    expect(next.points).toEqual([a, b, at(1500, 100), c]);
    expect(next.segments).toHaveLength(3);
    expect(next.segments[0]).toBe(plan.segments[0]);
  });

  it('keeps a hand-drawn leg hand-drawn when splitting it', async () => {
    const drawn = { ...plan, off: [true, false] };
    const router = async (): Promise<LngLat[]> => { throw new Error('router must not be asked'); };
    const next = await insertAlong(drawn, at(500, 100), router);
    expect(next.off).toEqual([true, true, false]);
  });

  it('joins the neighbours when a middle point is removed', async () => {
    const next = await removePoint(plan, 1, straight);
    expect(next.points).toEqual([a, c]);
    expect(next.segments).toEqual([[a, c]]);
  });

  it('drops the end leg when an end is removed, without asking the router', async () => {
    const router = async (): Promise<LngLat[]> => { throw new Error('no'); };
    expect((await removePoint(plan, 0, router)).segments).toEqual([[b, c]]);
    expect((await removePoint(plan, 2, router)).segments).toEqual([[a, b]]);
    expect((await removePoint({ points: [a], segments: [] }, 0, router)).points).toEqual([]);
  });

  it('reorders points and only redraws the legs that changed', async () => {
    const four: Plan = { points: [a, b, c, d], segments: [[a, b], [b, c], [c, d]] };
    const next = await reorderPoint(four, 3, 2, straight);
    expect(next.points).toEqual([a, b, d, c]);
    expect(next.segments[0]).toBe(four.segments[0]);
    expect(trekLine(next).at(-1)).toEqual(c);
  });

  it('ignores a move off the end of the list', async () => {
    expect(await reorderPoint(plan, 0, -1, straight)).toBe(plan);
  });
});

describe('dead-end spurs', () => {
  it('finds a short there-and-back', () => {
    const line = [a, at(500), at(500, 60), at(500), at(1000)];
    const spurs = findSpurs(line);
    expect(spurs).toHaveLength(1);
    expect(spurs[0].metres).toBeGreaterThan(45);
    expect(spurs[0].metres).toBeLessThan(75);
  });

  it('leaves a deliberate out and back alone', () => {
    expect(findSpurs([a, b, a])).toEqual([]);
  });

  it('leaves a sharp switchback alone', () => {
    expect(findSpurs([a, at(200), at(0, 30)])).toEqual([]);
  });
});

describe('surface and path types', () => {
  it('adds up the ground underfoot, longest first', () => {
    const edges = [
      { length: 1, use: 'path', surface: 'path' },
      { length: 2, use: 'track', surface: 'gravel' },
      { length: 0.5, use: 'road', surface: 'paved_smooth' },
      { length: 0.25, use: 'footway', surface: 'dirt' },
    ];
    expect(wayTypes(edges, 4000)).toEqual([
      { kind: 'jeep', metres: 2000 }, { kind: 'singletrack', metres: 1000 }, { kind: 'paved', metres: 500 },
      { kind: 'dirt', metres: 250 }, { kind: 'other', metres: 250 },
    ]);
  });

  it('says nothing when the router matched nothing', () => {
    expect(wayTypes([], 1000)).toEqual([]);
  });
});

describe('planner drawer', () => {
  it('moves one height per swipe and stays in range', () => {
    expect(nextDetent(1, -80)).toBe(2);
    expect(nextDetent(1, 80)).toBe(0);
    expect(nextDetent(2, -80)).toBe(2);
    expect(nextDetent(0, 80)).toBe(0);
  });

  it('opens further on a tap, and closes from the top', () => {
    expect(nextDetent(0, 0)).toBe(1);
    expect(nextDetent(2, 5)).toBe(0);
  });
});

it('words the trail grade plainly', () => {
  expect([1, 2, 3, 4, 6].map(levelOf)).toEqual(['easy', 'moderate', 'moderate', 'hard', 'hard']);
  expect(lineLength(plan.segments[0])).toBeGreaterThan(900);
});
