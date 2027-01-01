import { describe, expect, it } from 'vitest';
import { daylight, daylightMargin } from './daylight';
import { climbAndDescent, climbStats, heightAt, remainingProfile } from './elevation';
import { bearing, cumulative, decodePolyline6, distance, lineLength, pointAt, sampleLine, snapToLine, type LngLat } from './geo';
import { readGpx, writeGpx } from './gpx';
import { toItm } from './grid';
import { findCrossings, type Areas } from './hazards';
import { follow, NAV_START, remaining, wayBack, type NavEvent, type NavState } from './navigate';
import { DEFAULT_WALKER, learnFactor, movingMinutes, walkingMinutes } from './walktime';

const M = 1 / 111195; // one metre of latitude, in degrees
const north = (m: number, eastM = 0): LngLat => [35.5 + (eastM * M) / Math.cos((31.5 * Math.PI) / 180), 31.5 + m * M];
const straight = Array.from({ length: 101 }, (_, i) => north(i * 50)); // 5 km due north
const cum = cumulative(straight);

/** Walk through points at 1.2 m/s and collect what the app would announce. */
function walk(line: LngLat[], path: LngLat[], accuracy = 8, from: NavState = NAV_START) {
  const c = cumulative(line);
  let state = from;
  let time = state.lastTime || 1_000_000;
  const events: NavEvent[] = [];
  const alongs: number[] = [];
  path.forEach((point, i) => {
    time += i ? Math.max(1, distance(path[i - 1], point) / 1.2) * 1000 : 1000;
    const u = follow(line, c, state, { point, accuracy, time });
    state = u.state;
    if (u.event) events.push(u.event);
    alongs.push(state.along);
  });
  return { state, events, alongs };
}

describe('distance and lines', () => {
  it('matches a known distance (Jerusalem to Tel Aviv, about 54 km)', () => {
    expect(distance([35.2137, 31.7683], [34.7818, 32.0853]) / 1000).toBeCloseTo(53.9, 0);
  });
  it('measures, samples and finds points along a line', () => {
    expect(lineLength(straight)).toBeCloseTo(5000, 0);
    const s = sampleLine(straight, 30);
    expect(s.points.length).toBe(168);
    expect(s.points.at(-1)).toEqual(straight.at(-1));
    expect(distance(pointAt(straight, cum, 1234), north(1234))).toBeLessThan(0.5);
    expect(bearing(north(0), north(0, 100))).toBeCloseTo(90, 0);
  });
  it('snaps sideways', () => {
    const s = snapToLine(straight, cum, north(1000, 60))!;
    expect(s.along).toBeCloseTo(1000, 0);
    expect(s.offset).toBeCloseTo(60, 0);
  });
  it('decodes the router shape format', () => {
    const encode = (pts: LngLat[]) => {
      let out = '';
      let [pLat, pLng] = [0, 0];
      const put = (d: number) => {
        let v = d < 0 ? ~(d << 1) : d << 1;
        while (v >= 32) {
          out += String.fromCharCode((32 | (v & 31)) + 63);
          v >>= 5;
        }
        out += String.fromCharCode(v + 63);
      };
      for (const [lng, lat] of pts) {
        const [a, b] = [Math.round(lat * 1e6), Math.round(lng * 1e6)];
        put(a - pLat);
        put(b - pLng);
        [pLat, pLng] = [a, b];
      }
      return out;
    };
    const pts: LngLat[] = [[35.354, 31.3157], [35.3639, 31.31251], [-0.5, -12.25]];
    expect(decodePolyline6(encode(pts))).toEqual(pts);
  });
});

describe('climb', () => {
  it('adds up a hill and ignores small noise', () => {
    expect(climbAndDescent([0, 50, 100, 60, 20, 80])).toEqual({ climb: 160, descent: 80 });
    expect(climbAndDescent([100, 102, 99, 101, 98, 101])).toEqual({ climb: 0, descent: 0 });
    expect(climbAndDescent([500, 400, 300])).toEqual({ climb: 0, descent: 200 });
    expect(climbAndDescent([])).toEqual({ climb: 0, descent: 0 });
  });
  it('works below sea level', () => {
    const at = Array.from({ length: 41 }, (_, i) => i * 30);
    const s = climbStats({ at, height: at.map((d) => -400 + d / 3) });
    expect(s.climb).toBeCloseTo(400, 0);
    expect([s.lowest, s.highest]).toEqual([-400, 0]);
    expect(s.steepest).toBeCloseTo(33.3, 0);
  });
  it('looks up heights and cuts the profile at your position', () => {
    const p = { at: [0, 100, 200], height: [0, 50, 20] };
    expect(heightAt(p, 150)).toBe(35);
    expect(remainingProfile(p, 150)).toEqual({ at: [150, 200], height: [35, 20] });
    expect(remainingProfile(p, 200)).toEqual({ at: [200], height: [20] });
  });
});

describe('walking time', () => {
  const at = Array.from({ length: 401 }, (_, i) => i * 30);
  it('takes 3 hours for 12 flat km', () => {
    expect(walkingMinutes({ at, height: at.map(() => 0) })).toBeCloseTo(180, 0);
  });
  it('adds time for climbing: 12 km with 900 m up is 4.5 hours', () => {
    expect(walkingMinutes({ at, height: at.map((d) => (d / 12000) * 900) })).toBeCloseTo(270, -1);
  });
  it('slows down for a heavy pack and learns your pace gradually', () => {
    const flat = { at, height: at.map(() => 0) };
    expect(walkingMinutes(flat, { ...DEFAULT_WALKER, packKg: 18 })).toBeCloseTo(198, 0);
    expect(learnFactor(DEFAULT_WALKER, 234, flat)).toBeCloseTo(1.1, 2);
    expect(learnFactor(DEFAULT_WALKER, 5, { at: [0, 100], height: [0, 0] })).toBe(1);
  });
});

describe('recorded hikes', () => {
  it('leaves rests and GPS gaps out of moving time', () => {
    const at = (m: number, min: number) => ({ point: north(m), time: min * 60_000 });
    // 2 min walking, 1 min resting, a 30 min gap, 1 min walking
    expect(movingMinutes([at(0, 0), at(70, 1), at(140, 2), at(141, 3), at(900, 33), at(970, 34)])).toBeCloseTo(3, 5);
  });
});

describe('following a route', () => {
  it('stays quiet on the trail and announces arrival once', () => {
    const r = walk(straight, straight.map((_, i) => north(i * 50, (i % 3) * 8 - 8)));
    expect(r.events).toEqual(['arrived']);
  });
  it('warns after leaving the trail, then says when you are back', () => {
    const path = [
      ...[0, 50, 100, 150, 200].map((m) => north(m)),
      ...[30, 60, 90, 120].map((e) => north(200, e)),
      ...[60, 20, 0].map((e) => north(250, e)),
      north(300),
    ];
    expect(walk(straight, path).events).toEqual(['left-route', 'back-on-route']);
  });
  it('ignores one wild GPS point and very poor signal', () => {
    expect(walk(straight, [north(0), north(50), north(60, 300), north(100), north(150)]).events).toEqual([]);
    expect(walk(straight, [0, 1, 2, 3, 4].map((i) => north(i * 50, 500)), 200).events).toEqual([]);
  });
  it('needs a bigger error before warning when the signal is weak', () => {
    const path = [0, 1, 2, 3, 4, 5].map((i) => north(i * 50, 60));
    expect(walk(straight, path, 50).events).toEqual([]);
    expect(walk(straight, path, 8).events).toEqual(['left-route']);
  });
  it('does not jump ahead on an out-and-back trail', () => {
    const out = Array.from({ length: 41 }, (_, i) => north(i * 50));
    const line = [...out, ...[...out].reverse().slice(1)];
    const r = walk(line, line);
    for (let i = 1; i < r.alongs.length; i++) expect(r.alongs[i] - r.alongs[i - 1]).toBeLessThan(120);
    expect(r.state.along).toBeCloseTo(4000, -2);
    expect(r.events).toEqual(['arrived']);
  });
  it('follows you when you really do turn back', () => {
    const there = straight.slice(0, 21);
    const r = walk(straight, [...there, ...[...there].reverse().slice(1, 11)]);
    expect(r.state.along).toBeCloseTo(500, -2);
    expect(r.events).toEqual([]);
  });
  it('starts a loop at the beginning, not the end', () => {
    const loop = [north(0), north(1000), north(1000, 1000), north(0, 1000), north(0)];
    const r = walk(loop, [north(0), north(20)]);
    expect(r.state.along).toBeLessThan(50);
    expect(r.events).toEqual([]);
  });
  it('carries on correctly after the app is restarted mid-walk', () => {
    const first = walk(straight, straight.slice(0, 40));
    const saved = JSON.parse(JSON.stringify(first.state)) as NavState;
    const second = walk(straight, straight.slice(40, 60), 8, saved);
    expect(second.state.along).toBeCloseTo(2950, -1);
    expect(second.events).toEqual([]);
  });
  it('picks up again after a long gap without GPS', () => {
    const first = walk(straight, straight.slice(0, 10));
    const later = { point: north(3000), accuracy: 10, time: first.state.lastTime + 40 * 60_000 };
    const u = follow(straight, cum, first.state, later);
    expect(u.state.along).toBeCloseTo(3000, -1);
  });
  it('reports what is left and the way back', () => {
    const at = cum;
    const r = remaining({ at, height: at.map((d) => d / 10) }, 2000, DEFAULT_WALKER);
    expect(r.metres).toBeCloseTo(3000, 0);
    expect(r.climb).toBeCloseTo(300, -1);
    const back = wayBack(straight, north(1000, 200));
    expect(back.metres).toBeCloseTo(200, 0);
    expect(back.bearing).toBeCloseTo(270, 0);
  });
});

describe('warning areas', () => {
  const box = (s: number, n: number, kind: string) => ({
    type: 'Feature' as const,
    properties: { kind, name: kind },
    geometry: { type: 'Polygon' as const, coordinates: [[north(s, -100), north(s, 100), north(n, 100), north(n, -100), north(s, -100)]] },
  });
  const areas = {
    type: 'FeatureCollection',
    features: [box(500, 4000, 'reserve'), box(2000, 2400, 'firing_zone'), box(9000, 9500, 'firing_zone')],
  } as unknown as Areas;
  it('finds only the areas crossed, firing zones first', () => {
    const c = findCrossings(straight, areas);
    expect(c.map((x) => x.kind)).toEqual(['firing_zone', 'reserve']);
    expect(c[0].from).toBeCloseTo(2000, -2);
    expect(c[0].metres).toBeCloseTo(400, -2);
  });
});

describe('grid, daylight and files', () => {
  it('matches the PROJ library on the Israeli grid (Masada, Haifa, Eilat)', () => {
    expect(toItm([35.354, 31.3157])).toEqual({ east: 233693, north: 580451 });
    expect(toItm([34.9896, 32.794])).toEqual({ east: 199332, north: 744390 });
    expect(toItm([34.9519, 29.5577])).toEqual({ east: 194982, north: 385574 });
  });
  it('knows when it gets dark in Jerusalem on 1 January', () => {
    const noon = new Date('2027-01-01T10:00:00Z');
    const d = daylight(noon, [35.2137, 31.7683]);
    // Published sunset: about 16:46 local time.
    expect(Math.abs(d.sunset.getTime() - Date.parse('2027-01-01T14:46:00Z'))).toBeLessThan(3 * 60_000);
    expect(daylightMargin(noon, 240, [35.2137, 31.7683])).toBeGreaterThan(30);
    expect(daylightMargin(noon, 360, [35.2137, 31.7683])).toBeLessThan(0);
  });
  it('round-trips a GPX file, Hebrew and symbols included', () => {
    const pts = [
      { point: [35.354, 31.3157] as LngLat, ele: -12.5, time: 1_800_000_000_000 },
      { point: [35.3639, 31.31251] as LngLat, ele: 0, time: 1_800_000_060_000 },
    ];
    const back = readGpx(writeGpx('מצדה <"&>', pts, [{ point: [35.36, 31.31], name: 'מים' }]));
    expect(back.name).toBe('מצדה <"&>');
    expect(back.points).toEqual(pts);
    expect(back.waypoints).toEqual([{ point: [35.36, 31.31], name: 'מים' }]);
  });
  it('reads route-only files and refuses broken ones', () => {
    expect(readGpx('<gpx><rte><rtept lat="31" lon="35"/><rtept lat="31.1" lon="35"/></rte></gpx>').points).toHaveLength(2);
    expect(() => readGpx('<gpx></gpx>')).toThrow();
    expect(() => readGpx('<kml/>')).toThrow();
  });
});
