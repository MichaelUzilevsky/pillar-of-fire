import type { Trek } from './trek';
import { trekToGpx } from './trek';
import { unzip, zip } from './zip';

const encoder = new TextEncoder();

/** One file with every trek: the full plan as JSON, and a GPX of each for other apps. */
export function packTreks(treks: Trek[]): Uint8Array {
  return zip(treks.flatMap((trek) => [
    { name: `${trek.id}.trek.json`, data: encoder.encode(JSON.stringify(trek)) },
    { name: `${trek.id}.gpx`, data: encoder.encode(trekToGpx(trek)) },
  ]));
}

const isPoint = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n));

/** A shared file is someone else's input: anything that isn't a whole trek is rejected. */
export function readTrek(value: unknown): Trek {
  const t = value as Partial<Trek> | null;
  if (!t || typeof t.name !== 'string' || !Array.isArray(t.points) || !t.points.every(isPoint)
    || !Array.isArray(t.segments) || !t.segments.length
    || !t.segments.every((s) => Array.isArray(s) && s.length > 1 && s.every(isPoint))) {
    throw new Error('bad-trek');
  }
  return {
    id: '', name: t.name, created: Number(t.created) || 0, updated: Number(t.updated) || 0,
    startDate: typeof t.startDate === 'string' && /^\d{4}-\d\d-\d\d$/.test(t.startDate) ? t.startDate : null,
    stops: Array.isArray(t.stops) ? t.stops.filter((n) => Number.isFinite(n)) : [],
    imported: !!t.imported, points: t.points, segments: t.segments,
    off: Array.isArray(t.off) ? t.off.map(Boolean) : [],
    caches: Array.isArray(t.caches) ? t.caches.filter((c) => isPoint(c?.point) && Number.isFinite(c.litres))
      // Someone else's stash is only a plan until you see it yourself.
      .map((c) => ({ ...c, confirmed: false })) : [],
    pins: Array.isArray(t.pins) ? t.pins.filter((p) => isPoint(p?.point) && typeof p.text === 'string') : [],
  };
}

export const unpackTreks = (data: Uint8Array): Trek[] =>
  unzip(data)
    .filter((e) => e.name.endsWith('.trek.json'))
    .map((e) => readTrek(JSON.parse(new TextDecoder().decode(e.data))));
