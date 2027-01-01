/// <reference path="../node_modules/@maplibre/maplibre-react-native/src/assets/png.d.ts" />
import { GeoJSONSource, Images, Layer } from '@maplibre/maplibre-react-native';
import headingIcon from '../node_modules/@maplibre/maplibre-react-native/src/assets/heading.png';
import type { MyPosition as Position } from '../src/data/position';

const BLUE = '#1a73e8';
const METRES_PER_PIXEL_AT_ZOOM_0 = 78_271.5;

/** The blue dot, its accuracy circle and the wedge showing which way the phone points. */
export function MyPosition({ point, accuracy, heading }: Position) {
  const pixels = accuracy / (METRES_PER_PIXEL_AT_ZOOM_0 * Math.cos((point[1] * Math.PI) / 180));
  return (
    <>
      <Images images={{ 'my-heading': headingIcon }} />
      <GeoJSONSource id="me" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: point } }}>
        <Layer key="me-accuracy" id="me-accuracy" type="circle" paint={{
          'circle-color': BLUE, 'circle-opacity': 0.15, 'circle-pitch-alignment': 'map',
          'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 0, pixels, 22, pixels * 2 ** 22],
        }} />
        {/* The keys matter: without them, adding the wedge reuses a layer under a new id and the app dies. */}
        {heading !== null && (
          <Layer key="me-heading" id="me-heading" type="symbol" layout={{
            'icon-image': 'my-heading', 'icon-rotate': heading, 'icon-rotation-alignment': 'map',
            'icon-allow-overlap': true, 'icon-ignore-placement': true,
          }} />
        )}
        <Layer key="me-edge" id="me-edge" type="circle" paint={{ 'circle-radius': 10, 'circle-color': '#ffffff' }} />
        <Layer key="me-dot" id="me-dot" type="circle" paint={{ 'circle-radius': 7, 'circle-color': BLUE }} />
      </GeoJSONSource>
    </>
  );
}
