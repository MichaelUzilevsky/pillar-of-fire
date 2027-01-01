import { distance, type LngLat } from './geo';

const METRES_PER_DEGREE = 111_195;
const MIN_RADIUS_M = 400;
const STEP_M = 200;

export type Peek = { route: string; back: string; radius: number };

/** The route around you as SVG paths in a square box, you in the middle and north up. No map needed. */
export function peekDrawing(line: LngLat[], here: LngLat, back: LngLat[] | null, size: number): Peek {
  const nearest = line.reduce((best, p) => Math.min(best, distance(here, p)), Infinity);
  const wanted = Number.isFinite(nearest) ? nearest * 1.25 : 0;
  const radius = Math.ceil(Math.max(MIN_RADIUS_M, wanted) / STEP_M) * STEP_M;
  const scale = size / (2 * radius);
  const squeeze = Math.cos((here[1] * Math.PI) / 180);
  const at = (degrees: number) => +(size / 2 + degrees * METRES_PER_DEGREE * scale).toFixed(1);
  const path = (points: LngLat[]) => points
    .map(([lng, lat], i) => `${i ? 'L' : 'M'}${at((lng - here[0]) * squeeze)},${at(here[1] - lat)}`)
    .join('');
  return { route: path(line), back: back ? path(back) : '', radius };
}
