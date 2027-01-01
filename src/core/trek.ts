import type { LngLat } from './geo';
import { writeGpx, type GpxFile } from './gpx';

export type Plan = {
  points: LngLat[];
  segments: LngLat[][];
  /** Which segments were drawn by hand across unmapped ground. */
  off?: boolean[];
  /** Overnight stops, as metres along the route. */
  stops?: number[];
};
/** Water you stash yourself. Only a confirmed one counts as a source. */
export type Cache = { id: string; point: LngLat; litres: number; date: string; confirmed: boolean };
export type Pin = { id: string; point: LngLat; kind: 'trailhead' | 'bailout'; text: string };
export type Trek = Plan & {
  id: string;
  name: string;
  created: number;
  updated: number;
  /** YYYY-MM-DD, or null while no date is set. */
  startDate: string | null;
  /** Overnight stops you chose, as metres along the route. */
  stops: number[];
  /** Read from a file: its one long leg can't be undone, or the whole route would go. */
  imported?: boolean;
  caches?: Cache[];
  pins?: Pin[];
};

export const canUndo = (trek: Trek) => trek.points.length > (trek.imported ? 2 : 0);

export const joinSegments = (segments: LngLat[][]): LngLat[] =>
  segments.flatMap((seg, i) => (i ? seg.slice(1) : seg));

export const trekLine = (plan: Plan) => joinSegments(plan.segments);

export const trekToGpx = (trek: Trek, waypoints: GpxFile['waypoints'] = []) =>
  writeGpx(trek.name, trekLine(trek).map((point) => ({ point })), waypoints);

export function trekFromGpx(file: GpxFile, id: string, now: number, fallbackName = ''): Trek {
  const line = file.points.map((p) => p.point);
  return {
    id,
    name: file.name.trim() || fallbackName,
    created: now,
    updated: now,
    startDate: null,
    stops: [],
    imported: true,
    points: [line[0], line[line.length - 1]],
    segments: [line],
  };
}
