import { describe, expect, it } from 'vitest';
import { difficultyStats } from './difficulty';
import type { Profile } from './elevation';
import { emergencyText } from './emergency';
import { endsAfter, reminderTimes } from './expiry';
import { lineLength, type LngLat } from './geo';
import { reachesPosition } from './navigate';
import { readGpx } from './gpx';
import { dryStretch, nextAhead, placesAlong, type Place } from './places';
import { DEFAULT_PREFS, cleanPrefs } from './prefs';
import { splitDays } from './stages';
import { canUndo, trekFromGpx, trekLine, trekToGpx, type Trek } from './trek';
import { DEFAULT_WALKER } from './walktime';
import { addDays, dayKey, isStale, parseForecast, parseWarnings } from './weather';

const M = 1 / 111195;
const north = (m: number, eastM = 0): LngLat => [35.5 + (eastM * M) / Math.cos((31.5 * Math.PI) / 180), 31.5 + m * M];
const line = Array.from({ length: 401 }, (_, i) => north(i * 100)); // 40 km due north
const flat: Profile = { at: line.map((_, i) => i * 100), height: line.map(() => 200) };
const place = (m: number, cls: Place['class'], eastM = 0, extra: Partial<Place> = {}): Place => ({
  id: `${cls}-${m}`, point: north(m, eastM), class: cls, ...extra,
});
const limits = { km: 15, climb: 1000 };

describe('splitting into days', () => {
  it('cuts at the daily distance limit', () => {
    const days = splitDays(flat, DEFAULT_WALKER, limits, []);
    expect(days.map((d) => Math.round(d.metres / 1000))).toEqual([15, 15, 10]);
    expect(days[0].camp).toBeNull();
    expect(days.at(-1)!.to).toBeCloseTo(40000, -1);
  });
  it('ends a day at a campsite in the second half of the reach', () => {
    const camps = placesAlong(line, [place(12000, 'camp_site'), place(3000, 'camp_site')], 300);
    const days = splitDays(flat, DEFAULT_WALKER, limits, camps);
    expect(days[0].to).toBeCloseTo(12000, -1);
    expect(days[0].camp?.id).toBe('camp_site-12000');
  });
  it('cuts earlier when the climb limit is reached first', () => {
    const steep: Profile = { at: flat.at, height: flat.at.map((d) => d * 0.1) };
    const days = splitDays(steep, DEFAULT_WALKER, { km: 30, climb: 500 }, []);
    expect(days[0].metres).toBeLessThanOrEqual(5100);
    expect(days[0].climb).toBeLessThanOrEqual(510);
  });
  it('uses the overnight stops you chose instead of the limits', () => {
    const days = splitDays(flat, DEFAULT_WALKER, limits, [], [22000]);
    expect(days.map((d) => Math.round(d.metres / 1000))).toEqual([22, 18]);
  });
  it('returns nothing for a route with no length', () => {
    expect(splitDays({ at: [0], height: [0] }, DEFAULT_WALKER, limits, [])).toEqual([]);
  });
});

describe('places along the route', () => {
  const found = placesAlong(line, [
    place(8000, 'spring', 100), place(2000, 'drinking_water'), place(30000, 'water_tap'),
    place(20000, 'spring'), place(9000, 'shop', 2000),
  ], 300);
  it('keeps what is close, in walking order', () => {
    expect(found.map((p) => p.id)).toEqual(['drinking_water-2000', 'spring-8000', 'spring-20000', 'water_tap-30000']);
    expect(found[1].offset).toBeCloseTo(100, 0);
  });
  it('does not count unverified natural water in the dry stretch', () => {
    const dry = dryStretch(found, lineLength(line), {}, '2027-01-10');
    expect([dry.from, dry.to].map((d) => Math.round(d / 1000))).toEqual([2, 30]);
  });
  it('counts a source you checked recently, but not an old check', () => {
    const recent = dryStretch(found, lineLength(line), { 'spring-20000': { day: '2027-01-05', state: 'flowing' as const } }, '2027-01-10');
    expect(Math.round((recent.to - recent.from) / 1000)).toBe(18);
    const old = dryStretch(found, lineLength(line), { 'spring-20000': { day: '2026-11-01', state: 'flowing' as const } }, '2027-01-10');
    expect(Math.round((old.to - old.from) / 1000)).toBe(28);
  });
  it('never counts a tap mapped as not drinkable', () => {
    const bad = placesAlong(line, [place(20000, 'water_tap', 0, { drinkable: 'no' })], 300);
    expect(dryStretch(bad, 40000, {}, '2027-01-10')).toEqual({ from: 0, to: 40000 });
  });
  it('finds the next place of a kind ahead', () => {
    expect(nextAhead(found, 8500, (p) => p.class === 'spring')?.id).toBe('spring-20000');
    expect(nextAhead(found, 39000)).toBeNull();
  });
});

describe('treks and GPX', () => {
  const trek: Trek = {
    id: 'a', name: 'Test', created: 1, updated: 1, startDate: null, stops: [],
    points: [line[0], line[2]], segments: [[line[0], line[1]], [line[1], line[2]]],
  };
  it('joins segments without repeating the shared point', () => {
    expect(trekLine(trek)).toEqual([line[0], line[1], line[2]]);
  });
  it('round-trips through GPX', () => {
    const back = trekFromGpx(readGpx(trekToGpx(trek)), 'b', 5);
    expect(back.name).toBe('Test');
    expect(trekLine(back).length).toBe(3);
    expect(back.points.length).toBe(2);
  });
  it('names an unnamed file by the fallback', () => {
    const file = { name: '', points: [{ point: line[0] }, { point: line[1] }], waypoints: [] };
    expect(trekFromGpx(file, 'c', 0, 'My file').name).toBe('My file');
  });
});

describe('keeping routes safe', () => {
  const file = { name: 'x', points: [{ point: line[0] }, { point: line[1] }], waypoints: [] };
  it('never lets Undo remove an imported route', () => {
    const imported = trekFromGpx(file, 'd', 0);
    expect(canUndo(imported)).toBe(false);
    expect(canUndo({ ...imported, points: [...imported.points, line[2]] })).toBe(true);
    expect(canUndo({ ...imported, imported: false })).toBe(true);
  });
});

describe('preferences, difficulty, expiry and emergencies', () => {
  it('replaces nonsense with defaults and clamps the rest', () => {
    const p = cleanPrefs({ dayKm: 500, litresPerHour: Number.NaN, walker: { flatSpeed: 0, packKg: 12, factor: 1 } });
    expect(p.dayKm).toBe(50);
    expect(p.litresPerHour).toBe(DEFAULT_PREFS.litresPerHour);
    expect(p.walker.flatSpeed).toBe(2);
    expect(p.walker.packKg).toBe(12);
    expect(cleanPrefs(null)).toEqual(DEFAULT_PREFS);
  });
  it('reads the hardest mapped grade and how much is graded', () => {
    const stats = difficultyStats({ edges: [{ length: 1, sac_scale: 2 }, { length: 0.5, sac_scale: 0 }, { length: 0.5, sac_scale: 4 }] });
    expect(stats).toEqual({ hardest: 4, mapped: 0.75 });
    expect(difficultyStats({ edges: [{ length: 1 }] })).toBeNull();
  });
  it('knows when a trek outlasts the install', () => {
    const expiry = new Date(2027, 0, 8, 12).getTime();
    expect(endsAfter(expiry, '2027-01-06', 1)).toBe(false);
    expect(endsAfter(expiry, '2027-01-07', 1)).toBe(true);
    expect(endsAfter(expiry, '2027-01-07', 3)).toBe(true);
    expect(endsAfter(null, '2027-01-07', 3)).toBe(false);
    expect(reminderTimes(expiry, expiry - 5 * 86_400_000).map((r) => expiry - r.at)).toEqual([48 * 3_600_000, 12 * 3_600_000]);
    expect(reminderTimes(expiry, expiry - 3_600_000)).toEqual([]);
  });
  it('writes both coordinate systems and a map link', () => {
    const text = emergencyText({ point: [35.2137, 31.7683], accuracy: 12, time: 0 }, {
      help: 'I need help', coords: 'Coordinates', grid: 'Israeli grid', accuracy: (m) => `±${m} m`,
      taken: (ms) => `taken ${ms}`,
    });
    expect(text).toContain('I need help');
    expect(text).toContain('31.76830, 35.21370');
    expect(text).toMatch(/Israeli grid: \d{6} \/ \d{6}/);
    expect(text).toContain('±12 m');
    expect(text).toContain('taken 0');
    expect(text).toContain('maps.google.com');
  });
});

describe('weather and warnings', () => {
  const answer = {
    daily: {
      time: ['2027-01-01', '2027-01-02'], weather_code: [2, 63], temperature_2m_max: [19, 14],
      temperature_2m_min: [12, 9], apparent_temperature_max: [17, null], precipitation_sum: [0, 8],
      precipitation_probability_max: [0, 90], wind_speed_10m_max: [11, 30],
    },
  };
  it('reads one forecast or several', () => {
    expect(parseForecast(answer)[0][1]).toMatchObject({ date: '2027-01-02', rainMm: 8, feels: null });
    expect(parseForecast([answer, answer]).length).toBe(2);
    expect(() => parseForecast({ error: true })).toThrow();
  });
  it('reads the official warnings feed', () => {
    const rss = `<?xml version='1.0'?><rss><channel><lastBuildDate>Thu, 31 Dec 2026 23:35:00 GMT</lastBuildDate>
      <item><title>Flash floods</title><description>&lt;p style='x'&gt; Red warning in the desert. &lt;/p&gt;</description></item></channel></rss>`;
    const feed = parseWarnings(rss);
    expect(feed.items).toEqual([{ title: 'Flash floods', text: 'Red warning in the desert.' }]);
    expect(feed.published).toBe(Date.parse('2026-12-31T23:35:00Z'));
    expect(parseWarnings('<rss><channel><title>Warnings</title></channel></rss>').items).toEqual([]);
    expect(() => parseWarnings('<html></html>')).toThrow();
  });

  it('reads Hebrew the service sends as character codes', () => {
    const rss = `<rss><channel><item><title>&#1513;&#1497;&#1496;&#x5E4;&#x5D5;&#x5DF;</title>
      <description>&lt;p&gt; &#1506;&#1491; 06:00&#xa0;&#1489;&#1506;&#1512;&#1489;&#1492; &lt;/p&gt;</description></item></channel></rss>`;
    expect(parseWarnings(rss).items).toEqual([{ title: 'שיטפון', text: 'עד 06:00 בערבה' }]);
  });
  it('keeps a missing value unknown instead of calm', () => {
    const gaps = { daily: { ...answer.daily, precipitation_sum: [null, null], wind_speed_10m_max: [null, null], temperature_2m_max: [null, null] } };
    expect(parseForecast(gaps)[0][0]).toMatchObject({ rainMm: null, wind: null, high: null });
  });
  it('handles dates and staleness', () => {
    expect(dayKey(new Date(2027, 0, 31, 23))).toBe('2027-01-31');
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(isStale(0, 13 * 3_600_000)).toBe(true);
    expect(isStale(0, 3_600_000)).toBe(false);
  });
});

describe('way back', () => {
  it('does not call it a trail when the router started somewhere else', () => {
    expect(reachesPosition(north(0, 240), [north(0), north(20)])).toBe(false);
    expect(reachesPosition(north(0, 20), [north(0), north(20)])).toBe(true);
    expect(reachesPosition(north(0), [])).toBe(false);
  });
});
