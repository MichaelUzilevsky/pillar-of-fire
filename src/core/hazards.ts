import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { sampleLine, type LngLat } from './geo';

export type HazardKind = 'firing_zone' | 'military' | 'minefield' | 'reserve';
export type AreaProps = { kind: HazardKind; name?: string; name_en?: string };
export type Areas = FeatureCollection<Polygon | MultiPolygon, AreaProps>;
export type Crossing = AreaProps & { from: number; to: number; metres: number };

const SEVERITY: HazardKind[] = ['minefield', 'firing_zone', 'military', 'reserve'];

function bounds(f: Feature<Polygon | MultiPolygon>): [number, number, number, number] {
  const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  const rings = f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat();
  for (const ring of rings) {
    for (const [x, y] of ring) {
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], y);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], y);
    }
  }
  return b;
}

/** Every mapped area the route passes through, most serious first. Checks about every 20 m. */
export function findCrossings(line: LngLat[], areas: Areas): Crossing[] {
  const { points, at } = sampleLine(line, 20, 20000);
  if (!points.length) return [];
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    w = Math.min(w, x);
    s = Math.min(s, y);
    e = Math.max(e, x);
    n = Math.max(n, y);
  }
  const step = at[1] ?? 0;
  const out: Crossing[] = [];
  for (const f of areas.features) {
    const b = bounds(f);
    if (b[0] > e || b[2] < w || b[1] > n || b[3] < s) continue;
    let first = -1;
    let last = -1;
    let hits = 0;
    points.forEach((p, i) => {
      if (p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3]) return;
      if (!booleanPointInPolygon(p, f)) return;
      if (first < 0) first = i;
      last = i;
      hits++;
    });
    if (hits) out.push({ ...f.properties, from: at[first], to: at[last], metres: hits * step });
  }
  return out.sort((a, b) => SEVERITY.indexOf(a.kind) - SEVERITY.indexOf(b.kind) || a.from - b.from);
}
