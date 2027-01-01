import { describe, expect, it } from 'vitest';
import { ALERT_START, nextAlerts, speaks, type Situation } from './alerts';
import { packTreks, unpackTreks } from './bundle';
import { factorFrom } from './calibration';
import { EMERGENCY, dial } from './contacts';
import { addLeg, isLoop, movePoint, outAndBack, reverse, undoLeg } from './edit';
import { freshness } from './freshness';
import { cumulative, type LngLat } from './geo';
import { formatItm, parseCoords } from './grid';
import type { Areas } from './hazards';
import { follow, NAV_START } from './navigate';
import { cleanChecks, isReliable, nearestPlace, type Place } from './places';
import { cleanPrefs } from './prefs';
import { trekLine, type Trek } from './trek';
import { cacheStops, dryBetween, litresFor } from './water';
import { zoneDistance } from './zones';
import { crc32, unzip, zip } from './zip';

const M = 1 / 111195;
const at = (north: number, east = 0): LngLat => [35.5 + (east * M) / Math.cos((31.5 * Math.PI) / 180), 31.5 + north * M];

describe('off-route filter', () => {
  const line = [at(0), at(2000)];
  const cum = cumulative(line);
  const walk = (fixes: { east: number; accuracy: number }[]) => {
    let state = follow(line, cum, NAV_START, { point: at(100), accuracy: 5, time: 1 }).state;
    return fixes.map((f, i) => {
      const u = follow(line, cum, state, { point: at(200, f.east), accuracy: f.accuracy, time: 2000 + i * 1000 });
      state = u.state;
      return u.event;
    });
  };
  it('alerts on the third accurate fix beyond 45 m', () => {
    expect(walk([60, 60, 60].map((east) => ({ east, accuracy: 10 })))).toEqual([null, null, 'left-route']);
  });
  it('does not alert from fixes of 25 m accuracy or worse, and one breaks the run', () => {
    expect(walk([60, 60, 60].map((east) => ({ east, accuracy: 30 })))).toEqual([null, null, null]);
    expect(walk([{ east: 60, accuracy: 5 }, { east: 60, accuracy: 5 }, { east: 60, accuracy: 40 }, { east: 60, accuracy: 5 }])).toEqual([null, null, null, null]);
  });
});

describe('alerts', () => {
  const calm: Situation = { now: 100_000, offRoute: false, water: null, day: 1000, margin: 120, zone: null };
  it('repeats off-route every 45 s until muted, then says you are back', () => {
    const first = nextAlerts(ALERT_START, { ...calm, offRoute: true }, 45);
    expect(first.alerts).toEqual(['off-route']);
    expect(nextAlerts(first.state, { ...calm, offRoute: true, now: 120_000 }, 45).alerts).toEqual([]);
    expect(nextAlerts(first.state, { ...calm, offRoute: true, now: 146_000 }, 45).alerts).toEqual(['off-route']);
    expect(nextAlerts({ ...first.state, mutedUntil: 500_000 }, { ...calm, offRoute: true, now: 200_000 }, 45).alerts).toEqual([]);
    expect(nextAlerts(first.state, calm, 45).alerts).toEqual(['back']);
  });
  it('warns once for water, sunset and a firing zone', () => {
    const near = { ...calm, water: { id: 'a', metres: 150 }, margin: 10, zone: 400 };
    const first = nextAlerts(ALERT_START, near, 45);
    expect(first.alerts).toEqual(['water', 'sunset', 'zone']);
    expect(nextAlerts(first.state, near, 45).alerts).toEqual([]);
  });
  it('warns about sunset again on the next day of a trek', () => {
    const late = { ...calm, margin: 10 };
    const first = nextAlerts(ALERT_START, late, 45);
    expect(nextAlerts(first.state, { ...late, day: 2000 }, 45).alerts).toEqual(['sunset']);
  });
  it('speaks only critical cues when asked to', () => {
    expect([speaks('water', 'critical'), speaks('zone', 'critical'), speaks('zone', 'off')]).toEqual([false, true, false]);
  });
});

describe('water', () => {
  const spring: Place = { id: 's', point: at(0), class: 'spring' };
  it('trusts a check for the set window only, and never a dry source', () => {
    const checks = cleanChecks({ s: '2027-01-01' });
    expect(isReliable(spring, checks, '2027-01-08')).toBe(true);
    expect(isReliable(spring, checks, '2027-01-09')).toBe(false);
    expect(isReliable({ ...spring, class: 'water_tap' }, { s: { day: '2027-01-01', state: 'dry' } }, '2027-01-02')).toBe(false);
    expect(isReliable({ ...spring, class: 'shop' }, {}, '2027-01-02')).toBe(true);
  });
  it('counts only confirmed caches near the route', () => {
    const cache = { id: 'c', litres: 3, date: '2027-01-01', confirmed: true, point: at(500) };
    expect(cacheStops([at(0), at(1000)], [cache, { ...cache, confirmed: false }, { ...cache, point: at(500, 900) }], 300).map(Math.round)).toEqual([500]);
    expect(litresFor(95, 0.7)).toBe(1.5);
  });
  it('keeps a day\'s dry stretch inside that day', () => {
    expect(dryBetween([500, 12_000, 14_000], 10_000, 20_000)).toEqual({ from: 14_000, to: 20_000 });
    expect(dryBetween([], 10_000, 20_000)).toEqual({ from: 10_000, to: 20_000 });
  });
  it('finds the place tapped', () => {
    expect(nearestPlace([spring], at(20), 50)?.id).toBe('s');
    expect(nearestPlace([spring], at(80), 50)).toBeNull();
  });
});

describe('editing a route', () => {
  const plan = addLeg(addLeg({ points: [at(0)], segments: [] }, at(100), [at(0), at(100)], false), at(100, 100), [at(100), at(100, 100)], true);
  it('undoes, reverses and goes out and back, keeping off-trail marks', () => {
    expect(undoLeg(plan).off).toEqual([false]);
    expect(reverse(plan).off).toEqual([true, false]);
    const there = outAndBack(plan);
    expect(there.off).toEqual([false, true, true, false]);
    expect(isLoop(there)).toBe(true);
    expect(trekLine(there)).toHaveLength(5);
  });
  it('keeps night stops at the same places when reversed', () => {
    expect(reverse({ ...plan, stops: [50] }).stops![0]).toBeCloseTo(150, 0);
  });
  it('moves a waypoint and reroutes only its trail legs', async () => {
    const asked: LngLat[][] = [];
    const moved = await movePoint(plan, 1, at(150), async (a, b) => (asked.push([a, b]), [a, b]));
    expect(asked).toHaveLength(1);
    expect(moved.segments[1]).toEqual([at(150), at(100, 100)]);
  });
});

it('rates forecasts by age', () => {
  const H = 3_600_000;
  expect([freshness(100 * H, 105 * H), freshness(100 * H, 107 * H), freshness(100 * H, 125 * H), freshness(null, 0)]).toEqual(['fresh', 'old', 'unknown', 'unknown']);
});

it('measures the distance to a firing zone', () => {
  const ring = [at(1000), at(1000, 100), at(1100, 100), at(1100), at(1000)];
  const areas: Areas = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { kind: 'firing_zone' }, geometry: { type: 'Polygon', coordinates: [ring] } }] };
  expect(zoneDistance(areas, at(700, 50), 500)).toBeCloseTo(300, -1);
  expect(zoneDistance(areas, at(1050, 50), 500)).toBe(0);
  expect(zoneDistance(areas, at(0), 500)).toBeNull();
});

it('reads grid and latitude coordinates typed into search', () => {
  const point = parseCoords('222286 631556')!;
  expect(formatItm(point)).toBe('222286 / 631556');
  expect(parseCoords('31.5, 35.5')).toEqual([35.5, 31.5]);
  expect(parseCoords('Masada')).toBeNull();
});

describe('trek bundle', () => {
  const trek: Trek = { id: 'a', name: 'מצדה', created: 1, updated: 2, startDate: null, stops: [], points: [at(0), at(100)], segments: [[at(0), at(100)]], caches: [{ id: 'c', point: at(50), litres: 2, date: '2027-01-01', confirmed: true }] };
  it('round-trips, and a shared cache is not confirmed water', () => {
    const [back] = unpackTreks(packTreks([trek]));
    expect(back.name).toBe('מצדה');
    expect(back.caches![0].confirmed).toBe(false);
  });
  it('rejects damage', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const data = zip([{ name: 'x', data: new Uint8Array([1, 2, 3]) }]);
    data[31] ^= 1;
    expect(() => unzip(data)).toThrow('damaged-zip');
    expect(() => unpackTreks(new Uint8Array(40))).toThrow('not-zip');
  });
});

it('cleans new settings and averages only the ticked hikes', () => {
  expect(cleanPrefs({ offRouteM: 500, voice: 'shout' as never })).toMatchObject({ offRouteM: 100, voice: 'all', coords: 'itm' });
  expect(factorFrom([{ track: 1, time: 1, ratio: 1.3, use: true }, { track: 2, time: 2, ratio: 2, use: false }])).toBeCloseTo(1.1);
  expect(dial(EMERGENCY[4].call)).toBe('%2A3639');
});
