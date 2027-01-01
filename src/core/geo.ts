export type LngLat = [number, number];

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Metres between two points. */
export function distance(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from a to b, 0 to 360. */
export function bearing(a: LngLat, b: LngLat): number {
  const dLng = rad(b[0] - a[0]);
  const y = Math.sin(dLng) * Math.cos(rad(b[1]));
  const x =
    Math.cos(rad(a[1])) * Math.sin(rad(b[1])) -
    Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Metres from the start to each vertex. */
export function cumulative(line: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + distance(line[i - 1], line[i]));
  return line.length ? out : [];
}

export const lineLength = (line: LngLat[]) => cumulative(line).at(-1) ?? 0;

export function pointAt(line: LngLat[], cum: number[], along: number): LngLat {
  if (along <= 0) return line[0];
  const end = cum[cum.length - 1];
  if (along >= end) return line[line.length - 1];
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= along) lo = mid;
    else hi = mid;
  }
  const span = cum[hi] - cum[lo];
  const t = span ? (along - cum[lo]) / span : 0;
  return [
    line[lo][0] + (line[hi][0] - line[lo][0]) * t,
    line[lo][1] + (line[hi][1] - line[lo][1]) * t,
  ];
}

/** Evenly spaced points along a line, always including both ends. */
export function sampleLine(line: LngLat[], step: number, max = 4000): { points: LngLat[]; at: number[] } {
  if (line.length < 2) return { points: [...line], at: line.map(() => 0) };
  const cum = cumulative(line);
  const total = cum[cum.length - 1];
  const n = Math.min(max, Math.max(1, Math.ceil(total / step)));
  const at = Array.from({ length: n + 1 }, (_, i) => (total * i) / n);
  return { points: at.map((d) => pointAt(line, cum, d)), at };
}

export type Snap = { along: number; offset: number };

/** Nearest place on the line, optionally only between two distances along it. */
export function snapToLine(line: LngLat[], cum: number[], p: LngLat, from = -Infinity, to = Infinity): Snap | null {
  const kx = Math.cos(rad(p[1])) * rad(1) * R;
  const ky = rad(1) * R;
  let best: Snap | null = null;
  for (let i = 1; i < line.length; i++) {
    if (cum[i] < from || cum[i - 1] > to) continue;
    const ax = (line[i - 1][0] - p[0]) * kx;
    const ay = (line[i - 1][1] - p[1]) * ky;
    const dx = (line[i][0] - line[i - 1][0]) * kx;
    const dy = (line[i][1] - line[i - 1][1]) * ky;
    const len2 = dx * dx + dy * dy;
    const span = cum[i] - cum[i - 1];
    const lo = span ? Math.max(0, (from - cum[i - 1]) / span) : 0;
    const hi = span ? Math.min(1, (to - cum[i - 1]) / span) : 1;
    const t = len2 ? Math.max(lo, Math.min(hi, -(ax * dx + ay * dy) / len2)) : 0;
    const offset = Math.hypot(ax + t * dx, ay + t * dy);
    if (!best || offset < best.offset) {
      best = { along: cum[i - 1] + t * span, offset };
    }
  }
  return best;
}

/** Decodes the router's route shape (six decimal places). */
export function decodePolyline6(text: string): LngLat[] {
  const out: LngLat[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let value = 0;
    let byte: number;
    do {
      byte = text.charCodeAt(i++) - 63;
      value |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (i < text.length) {
    lat += next();
    lng += next();
    out.push([lng / 1e6, lat / 1e6]);
  }
  return out;
}
