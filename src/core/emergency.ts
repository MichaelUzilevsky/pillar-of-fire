import type { LngLat } from './geo';
import { formatItm, formatLatLng } from './grid';

export type Position = { point: LngLat; accuracy: number; time: number };
export type EmergencyWords = {
  help: string; coords: string; grid: string; accuracy: (metres: number) => string; taken: (time: number) => string;
};

/** A message to read out or text: both coordinate systems, how sure the phone is, and a map link. */
export function emergencyText(at: Position, words: EmergencyWords): string {
  const [lng, lat] = at.point;
  return [
    words.help,
    `${words.coords}: ${formatLatLng(at.point)}`,
    `${words.grid}: ${formatItm(at.point)}`,
    words.accuracy(Math.round(at.accuracy)),
    words.taken(at.time),
    `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`,
  ].join('\n');
}
