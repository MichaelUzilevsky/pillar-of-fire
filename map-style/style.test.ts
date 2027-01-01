import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DEFAULT_LAYERS, pillarStyle } from './style';

const files = { map: 'pmtiles://file:///x/map.pmtiles', terrain: 'pmtiles://file:///x/terrain.pmtiles', glyphs: 'file:///x/{fontstack}/{range}.pbf' };

const everything = { hills: true, zones: true, camps: true, water: true };

it.each(['he', 'en', 'both'] as const)('is a valid map style (%s)', (labels) => {
  expect(validateStyleMin(pillarStyle(files, { labels, layers: everything }))).toEqual([]);
  expect(validateStyleMin(pillarStyle(files, { labels, layers: DEFAULT_LAYERS, night: true }))).toEqual([]);
});

it('draws firing zones unless they are switched off', () => {
  const ids = (zones: boolean) => pillarStyle(files, { labels: 'he', layers: { ...everything, zones } }).layers.map((l) => l.id);
  expect(DEFAULT_LAYERS.zones).toBe(true);
  expect(ids(true)).toContain('zone-hatch');
  expect(ids(false)).not.toContain('military-fill');
});

it('only draws layers the pack contains', () => {
  const python = readFileSync(new URL('../pipeline/osm_layers.py', import.meta.url), 'utf8');
  const built = [...python.match(/LAYERS = \[([^\]]+)\]/)![1].matchAll(/"(\w+)"/g)].map((m) => m[1]).concat('contours');
  for (const layer of pillarStyle(files, { labels: 'he', layers: everything }).layers) {
    if ('source-layer' in layer) expect(built).toContain(layer['source-layer']);
  }
});

const layersWith = (layers: typeof everything) => pillarStyle(files, { labels: 'en', layers }).layers;
const idsWith = (layers: typeof everything) => layersWith(layers).map((l) => l.id);

it('shows water and camps as symbols, on by default', () => {
  expect(DEFAULT_LAYERS).toMatchObject({ water: true, camps: true });
  expect(idsWith(everything)).toEqual(expect.arrayContaining(['water-sure', 'water-unverified', 'camp']));
  expect(idsWith({ ...everything, water: false })).not.toContain('water-sure');
  expect(idsWith({ ...everything, water: false })).not.toContain('water-unverified');
  expect(idsWith({ ...everything, camps: false })).not.toContain('camp');
});

it('never draws a natural source as a dependable one', () => {
  const filter = JSON.stringify(layersWith(everything).find((l) => l.id === 'water-sure'));
  for (const natural of ['spring', 'well', 'cistern']) expect(filter).not.toContain(`"${natural}"`);
});

it('repeats a label along the edge of firing zones, in the map language', () => {
  const text = (labels: 'he' | 'en') => JSON.stringify(
    pillarStyle(files, { labels, layers: everything }).layers.find((l) => l.id === 'zone-edge-label'));
  expect(text('en')).toContain('Firing zone');
  expect(text('he')).toContain('שטח אש');
});
