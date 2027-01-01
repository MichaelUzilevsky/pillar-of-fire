import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { pillarStyle } from './style';

const files = { map: 'pmtiles://file:///x/map.pmtiles', terrain: 'pmtiles://file:///x/terrain.pmtiles', glyphs: 'file:///x/{fontstack}/{range}.pbf' };

it.each(['he', 'en'] as const)('is a valid map style (%s)', (language) => {
  expect(validateStyleMin(pillarStyle(files, language))).toEqual([]);
});

it('only draws layers the pack contains', () => {
  const python = readFileSync(new URL('../pipeline/osm_layers.py', import.meta.url), 'utf8');
  const built = [...python.match(/LAYERS = \[([^\]]+)\]/)![1].matchAll(/"(\w+)"/g)].map((m) => m[1]).concat('contours');
  for (const layer of pillarStyle(files, 'he').layers) {
    if ('source-layer' in layer) expect(built).toContain(layer['source-layer']);
  }
});
