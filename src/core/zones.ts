import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { cumulative, snapToLine, type LngLat } from './geo';
import type { Areas } from './hazards';

/** Metres to the nearest mapped firing zone or minefield (0 inside one), or null when none is near. */
export function zoneDistance(areas: Areas, point: LngLat, within: number): number | null {
  const padY = within / 111_000;
  const padX = padY / Math.cos((point[1] * Math.PI) / 180);
  let best: number | null = null;
  for (const f of areas.features) {
    if (f.properties.kind !== 'firing_zone' && f.properties.kind !== 'minefield') continue;
    const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const rings of polygons) {
      const near = rings[0].some((_, i) => i > 0 && overlaps(rings[0][i - 1] as LngLat, rings[0][i] as LngLat, point, padX, padY));
      const inside = booleanPointInPolygon(point, { type: 'Polygon', coordinates: rings });
      if (inside) return 0;
      if (!near) continue;
      for (const ring of rings) {
        const line = ring as LngLat[];
        const snap = snapToLine(line, cumulative(line), point);
        if (snap && snap.offset <= within && (best === null || snap.offset < best)) best = snap.offset;
      }
    }
  }
  return best;
}

/** Whether an edge's box comes within the padding of a point. Cheap test before measuring. */
const overlaps = (a: LngLat, b: LngLat, p: LngLat, padX: number, padY: number) =>
  Math.min(a[0], b[0]) - padX <= p[0] && Math.max(a[0], b[0]) + padX >= p[0] &&
  Math.min(a[1], b[1]) - padY <= p[1] && Math.max(a[1], b[1]) + padY >= p[1];
