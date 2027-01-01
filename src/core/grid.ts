import proj4 from 'proj4';
import type { LngLat } from './geo';

// Israeli Transverse Mercator (EPSG:2039), the grid on Israeli hiking maps.
const ITM =
  '+proj=tmerc +lat_0=31.7343936111111 +lon_0=35.2045169444444 +k=1.0000067 +x_0=219529.584 +y_0=626907.39 ' +
  '+ellps=GRS80 +towgs84=23.772,17.49,17.859,-0.3132,-1.85274,1.67299,-5.4262 +units=m +no_defs';

export function toItm(p: LngLat): { east: number; north: number } {
  const [east, north] = proj4('EPSG:4326', ITM, p);
  return { east: Math.round(east), north: Math.round(north) };
}

export const formatItm = (p: LngLat) => {
  const { east, north } = toItm(p);
  return `${east} / ${north}`;
};

export function fromItm(east: number, north: number): LngLat {
  const [lng, lat] = proj4(ITM, 'EPSG:4326', [east, north]);
  return [lng, lat];
}

/** Coordinates typed into search: Israeli grid "222286 631556", or "31.31, 35.36". Null otherwise. */
export function parseCoords(text: string): LngLat | null {
  const m = text.trim().match(/^(\d+(?:\.\d+)?)\s*[,/\s]\s*(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a >= 100_000 && a <= 300_000 && b >= 350_000 && b <= 820_000) return fromItm(a, b);
  if (a >= 29 && a <= 34 && b >= 34 && b <= 36) return [b, a];
  return null;
}

export const formatLatLng = (p: LngLat) => `${p[1].toFixed(5)}, ${p[0].toFixed(5)}`;
