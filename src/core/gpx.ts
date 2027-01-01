import { XMLParser } from 'fast-xml-parser';
import type { LngLat } from './geo';

export type TrackPoint = { point: LngLat; ele?: number; time?: number };
export type GpxFile = { name: string; points: TrackPoint[]; waypoints: { point: LngLat; name: string }[] };

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

export function writeGpx(name: string, points: TrackPoint[], waypoints: GpxFile['waypoints'] = []): string {
  const at = (p: LngLat) => `lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}"`;
  const wpt = waypoints.map((w) => `<wpt ${at(w.point)}><name>${esc(w.name)}</name></wpt>`).join('\n');
  const trk = points
    .map((p) => {
      const ele = p.ele === undefined ? '' : `<ele>${p.ele.toFixed(1)}</ele>`;
      const time = p.time === undefined ? '' : `<time>${new Date(p.time).toISOString()}</time>`;
      return `<trkpt ${at(p.point)}>${ele}${time}</trkpt>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Pillar of Fire" xmlns="http://www.topografix.com/GPX/1/1">
${wpt}
<trk><name>${esc(name)}</name><trkseg>
${trk}
</trkseg></trk>
</gpx>
`;
}

const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

/** Reads tracks, or routes when a file has no track. Throws when there is nothing usable. */
export function readGpx(xml: string): GpxFile {
  const doc = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false }).parse(xml);
  const gpx = doc?.gpx;
  if (!gpx) throw new Error('not-gpx');
  const point = (n: any): TrackPoint | null => {
    const lng = Number(n?.['@lon']);
    const lat = Number(n?.['@lat']);
    if (!n?.['@lon'] || !n?.['@lat'] || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return null;
    const ele = n.ele === undefined ? NaN : Number(n.ele);
    const time = Date.parse(n.time ?? '');
    return {
      point: [lng, lat],
      ...(Number.isFinite(ele) ? { ele } : {}),
      ...(Number.isFinite(time) ? { time } : {}),
    };
  };
  const keep = (nodes: any[]) => nodes.map(point).filter((p): p is TrackPoint => p !== null);
  let points = keep(list(gpx.trk).flatMap((t: any) => list(t?.trkseg).flatMap((s: any) => list(s?.trkpt))));
  if (!points.length) points = keep(list(gpx.rte).flatMap((r: any) => list(r?.rtept)));
  if (points.length < 2) throw new Error('empty-gpx');
  const named = list<any>(gpx.trk)[0]?.name ?? list<any>(gpx.rte)[0]?.name ?? gpx.metadata?.name ?? '';
  const waypoints = list<any>(gpx.wpt).flatMap((w) => {
    const p = point(w);
    return p ? [{ point: p.point, name: String(w.name ?? '') }] : [];
  });
  return { name: String(named), points, waypoints };
}
