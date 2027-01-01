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

export const formatLatLng = (p: LngLat) => `${p[1].toFixed(5)}, ${p[0].toFixed(5)}`;
