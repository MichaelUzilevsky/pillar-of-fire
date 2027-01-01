import type { LngLat } from './geo';

const MAX_POINTS = 120;

/** The shape of a route as an SVG path filling a small box, north up. No map needed. */
export function thumbnailPath(line: LngLat[], width: number, height: number, pad: number): string {
  if (line.length < 2) return '';
  const step = Math.ceil(line.length / MAX_POINTS);
  const kept = line.filter((_, i) => i % step === 0 || i === line.length - 1);
  // A degree of longitude is shorter than one of latitude.
  const squeeze = Math.cos((kept[0][1] * Math.PI) / 180);
  const xs = kept.map((p) => p[0] * squeeze);
  const ys = kept.map((p) => p[1]);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [bottom, top] = [Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((width - 2 * pad) / (right - left || 1e-9), (height - 2 * pad) / (top - bottom || 1e-9));
  const x = (v: number) => width / 2 + (v - (left + right) / 2) * scale;
  const y = (v: number) => height / 2 - (v - (bottom + top) / 2) * scale;
  return xs.map((v, i) => `${i ? 'L' : 'M'}${+x(v).toFixed(1)},${+y(ys[i]).toFixed(1)}`).join('');
}
