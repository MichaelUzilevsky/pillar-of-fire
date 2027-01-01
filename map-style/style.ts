import type { LayerSpecification, StyleSpecification } from '@maplibre/maplibre-gl-style-spec';

export type MapFiles = { map: string; terrain: string; glyphs: string };

export type Labels = 'he' | 'en' | 'both';
export type Layers = { hills: boolean; zones: boolean; camps: boolean; water: boolean };
export type Look = { labels: Labels; layers: Layers; night?: boolean };
export const DEFAULT_LAYERS: Layers = { hills: true, zones: true, camps: true, water: true };

/** Repeated along the edge of a firing zone. Map text, so it follows the map's language. */
const ZONE = { he: 'שטח אש', en: 'Firing zone', both: 'שטח אש · Firing zone' };

// Mapped taps and shops can be planned around; natural sources can't until you have seen them.
const TAPS = ['drinking_water', 'water_tap'];
const NATURAL = ['spring', 'well', 'cistern'];
const isClass = (classes: string[]) => ['match', ['get', 'class'], classes, true, false];
const undrinkable = ['==', ['get', 'drinkable'], 'no'];

const one = (language: 'he' | 'en') => ['coalesce', ['get', language === 'he' ? 'name' : 'name_en'], ['get', 'name']];
const label = (labels: Labels) => (labels !== 'both' ? one(labels)
  : ['case', ['all', ['has', 'name'], ['has', 'name_en'], ['!=', ['get', 'name'], ['get', 'name_en']]],
    ['concat', ['get', 'name'], '\n', ['get', 'name_en']], one('he')]);
const FONT = ['Noto Sans Regular'];
const BOLD = ['Noto Sans Medium'];
const zoom = (...stops: number[]) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];

export const COLOURS = {
  paper: '#f5f3ec', ink: '#22302b', halo: '#fbfaf5', route: '#3a4f0b', routeNight: '#b8d957', accent: '#ee6b17',
  red: '#d3322b', blue: '#1f62c9', green: '#1f8a3b', black: '#1c1c1c',
  orange: '#e57e0f', purple: '#8141b5', yellow: '#d9ab00', brown: '#85592f', other: '#a0522d',
};

/** A hiking map: painted trail colours on top, roads quiet underneath, warning areas always visible. */
export function pillarStyle(files: MapFiles, { labels, layers: show, night }: Look): StyleSpecification {
  const text = (size: unknown, colour: string = COLOURS.ink) => ({
    layout: { 'text-field': label(labels), 'text-font': FONT, 'text-size': size, 'text-max-width': 8 },
    paint: { 'text-color': colour, 'text-halo-color': COLOURS.halo, 'text-halo-width': 1.6 },
  });
  const from = (layer: string) => ({ source: 'map', 'source-layer': layer });
  const paint = (field: string) => ['match', ['get', field],
    ...(['red', 'blue', 'green', 'black', 'orange', 'purple', 'yellow', 'brown'] as const).flatMap((c) => [c, COLOURS[c]]),
    COLOURS.other];

  const layers = [
    { id: 'paper', type: 'background', paint: { 'background-color': COLOURS.paper } },
    {
      id: 'land', type: 'fill', ...from('land'),
      paint: {
        'fill-color': ['match', ['get', 'class'],
          'forest', '#cfdfb9', 'scrub', '#dfe5c6', 'orchard', '#dbe7c0', 'farmland', '#efeccf',
          'built', '#e6e0d8', 'sand', '#f2e6c4', 'rock', '#e3ddd2', COLOURS.paper],
        'fill-opacity': 0.9,
      },
    },
    {
      id: 'reserve-fill', type: 'fill', ...from('reserves'),
      paint: { 'fill-color': '#7fb069', 'fill-opacity': 0.1 },
    },
    {
      id: 'hills', type: 'hillshade', source: 'terrain',
      paint: {
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 7, 0.3, 12, 0.5, 16, 0.3],
        'hillshade-shadow-color': '#5b5344', 'hillshade-highlight-color': '#ffffff',
        'hillshade-accent-color': '#7a705c',
      },
    },
    { id: 'water', type: 'fill', ...from('water'), paint: { 'fill-color': '#a9cfe8' } },
    {
      id: 'stream', type: 'line', ...from('waterway'), filter: ['==', ['get', 'class'], 'flowing'],
      paint: { 'line-color': '#5f9fce', 'line-width': zoom(9, 0.6, 16, 2.5) },
    },
    {
      id: 'dry-stream', type: 'line', ...from('waterway'), filter: ['==', ['get', 'class'], 'dry'],
      paint: { 'line-color': '#7fb0d2', 'line-width': zoom(11, 0.5, 16, 1.6), 'line-dasharray': [5, 2, 1, 2] },
    },
    {
      id: 'contour', type: 'line', ...from('contours'), minzoom: 13, filter: ['==', ['get', 'index'], 0],
      paint: { 'line-color': '#a8834f', 'line-opacity': 0.4, 'line-width': 0.6 },
    },
    {
      id: 'contour-index', type: 'line', ...from('contours'), minzoom: 11, filter: ['==', ['get', 'index'], 1],
      paint: { 'line-color': '#a8834f', 'line-opacity': 0.65, 'line-width': zoom(11, 0.5, 15, 1.2) },
    },
    { id: 'building', type: 'fill', ...from('buildings'), minzoom: 14, paint: { 'fill-color': '#cfc6ba' } },
    {
      id: 'reserve-edge', type: 'line', ...from('reserves'), minzoom: 9,
      paint: { 'line-color': '#4f8a3c', 'line-width': 1.4, 'line-opacity': 0.8, 'line-dasharray': [2, 2] },
    },
    {
      id: 'military-fill', type: 'fill', ...from('military'),
      paint: { 'fill-color': '#c62828', 'fill-opacity': 0.12 },
    },
    {
      id: 'military-edge', type: 'line', ...from('military'),
      paint: { 'line-color': '#c62828', 'line-width': zoom(8, 0.8, 14, 2), 'line-dasharray': [3, 2] },
    },
    // Hatching marks firing zones apart from other military land, also for eyes that can't tell red from green.
    {
      id: 'zone-hatch', type: 'fill', ...from('military'), filter: ['==', ['get', 'class'], 'firing_zone'],
      paint: { 'fill-pattern': 'hatch' },
    },
    {
      id: 'road-edge', type: 'line', ...from('roads'),
      filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#b9a98f', 'line-width': zoom(6, 1.2, 12, 4, 16, 13) },
    },
    {
      id: 'road', type: 'line', ...from('roads'),
      filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'class'], ['motorway', 'trunk'], '#f2c879', 'primary', '#f7dea0', '#fffdf6'],
        'line-width': zoom(6, 0.7, 12, 2.6, 16, 10),
      },
    },
    {
      id: 'street', type: 'line', ...from('roads'), minzoom: 11,
      filter: ['match', ['get', 'class'], ['unclassified', 'residential', 'living_street', 'service', 'road', 'pedestrian'], true, false],
      paint: { 'line-color': '#c9bda9', 'line-width': zoom(11, 0.6, 16, 5) },
    },
    {
      id: 'track', type: 'line', ...from('roads'), minzoom: 11, filter: ['==', ['get', 'class'], 'track'],
      paint: { 'line-color': '#8d7a5b', 'line-width': zoom(11, 0.6, 16, 2.2), 'line-dasharray': [6, 2] },
    },
    {
      id: 'path', type: 'line', ...from('roads'), minzoom: 12,
      filter: ['match', ['get', 'class'], ['path', 'footway', 'bridleway', 'steps', 'cycleway'], true, false],
      paint: { 'line-color': '#6b5a40', 'line-width': zoom(12, 0.7, 16, 1.8), 'line-dasharray': [2, 1.5] },
    },
    // Trails are drawn as they are painted in Israel: the colour between two white stripes.
    {
      id: 'trail-edge', type: 'line', ...from('trails'), minzoom: 12,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#6f6a60', 'line-width': zoom(12, 6, 16, 12), 'line-opacity': 0.6 },
    },
    {
      id: 'trail-halo', type: 'line', ...from('trails'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': zoom(9, 2, 12, 5, 16, 10.5) },
    },
    {
      id: 'trail', type: 'line', ...from('trails'), filter: ['!', ['has', 'colour2']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': paint('colour'), 'line-width': zoom(9, 1.2, 13, 2.4, 16, 4.5) },
    },
    // Long trails such as the Israel Trail have two colours side by side.
    ...([['colour', -1], ['colour2', 1]] as const).map(([field, side]) => ({
      id: `trail-long-${field}`, type: 'line', ...from('trails'), filter: ['has', 'colour2'],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': paint(field), 'line-width': zoom(9, 1, 13, 1.7, 16, 3),
        'line-offset': ['interpolate', ['exponential', 1.5], ['zoom'], 9, side * 0.5, 13, side * 0.85, 16, side * 1.5],
      },
    })),
    {
      id: 'trail-also', type: 'line', ...from('trails'), filter: ['has', 'also'],
      paint: { 'line-color': paint('also'), 'line-width': zoom(9, 1, 13, 2, 16, 3.5), 'line-dasharray': [2, 3] },
    },
    {
      id: 'contour-label', type: 'symbol', ...from('contours'), minzoom: 13, filter: ['==', ['get', 'index'], 1],
      layout: {
        'symbol-placement': 'line', 'text-field': ['to-string', ['get', 'ele']], 'text-font': FONT, 'text-size': 10,
      },
      paint: { 'text-color': '#8a6a3c', 'text-halo-color': COLOURS.halo, 'text-halo-width': 1.4 },
    },
    {
      id: 'stream-label', type: 'symbol', ...from('waterway'), minzoom: 13,
      layout: { ...text(11).layout, 'symbol-placement': 'line' }, paint: text(11, '#2f6f9f').paint,
    },
    {
      id: 'trail-label', type: 'symbol', ...from('trails'), minzoom: 10, filter: ['has', 'name'],
      layout: { ...text(12).layout, 'symbol-placement': 'line', 'symbol-spacing': 300, 'text-offset': [0, -0.9] },
      paint: text(12).paint,
    },
    {
      id: 'military-label', type: 'symbol', ...from('military'), minzoom: 10, ...text(11, '#a01818'),
    },
    {
      id: 'zone-edge-label', type: 'symbol', ...from('military'), minzoom: 11, filter: ['==', ['get', 'class'], 'firing_zone'],
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': 220, 'text-field': ZONE[labels], 'text-font': BOLD,
        'text-size': 11, 'text-offset': [0, 0.9],
      },
      paint: { 'text-color': '#b53521', 'text-halo-color': COLOURS.halo, 'text-halo-width': 1.4 },
    },
    {
      id: 'reserve-label', type: 'symbol', ...from('reserves'), minzoom: 11, ...text(11, '#37692a'),
    },
    {
      id: 'poi-dot', type: 'circle', ...from('pois'),
      // Water and camps have symbols of their own.
      filter: ['!', isClass([...TAPS, ...NATURAL, 'shop', 'camp_site'])],
      paint: {
        'circle-radius': zoom(10, 2.5, 16, 6), 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.4,
        'circle-color': ['match', ['get', 'class'],
          ['waterfall'], '#1971c2',
          ['shelter', 'picnic_site'], '#4f6814',
          ['hospital', 'clinic'], '#c62828',
          'peak', '#6d4c2b', '#6f6a60'],
      },
    },
    {
      id: 'poi-label', type: 'symbol', ...from('pois'), minzoom: 12,
      layout: {
        ...text(11).layout, 'text-anchor': 'top', 'text-offset': [0, 0.7], 'text-optional': true,
        'text-field': ['case', ['all', ['==', ['get', 'class'], 'peak'], ['has', 'ele']],
          ['concat', ['coalesce', label(labels), ''], '\n', ['to-string', ['get', 'ele']]], label(labels)],
      },
      paint: text(11).paint,
    },
    {
      id: 'water-unverified', type: 'symbol', ...from('pois'), minzoom: 10, filter: ['any', isClass(NATURAL), ['all', isClass([...TAPS, 'shop']), undrinkable]],
      layout: { 'icon-image': 'water-unverified', 'icon-size': zoom(10, 0.6, 14, 1), 'icon-padding': 0 },
    },
    {
      id: 'water-sure', type: 'symbol', ...from('pois'), minzoom: 10, filter: ['all', isClass([...TAPS, 'shop']), ['!', undrinkable]],
      layout: { 'icon-image': 'water-sure', 'icon-size': zoom(10, 0.6, 14, 1), 'icon-padding': 0 },
    },
    {
      id: 'camp', type: 'symbol', ...from('pois'), minzoom: 10, filter: isClass(['camp_site']),
      layout: { 'icon-image': 'camp', 'icon-size': zoom(10, 0.6, 14, 1), 'icon-padding': 0 },
    },
    {
      id: 'place', type: 'symbol', ...from('places'),
      layout: {
        ...text(0).layout, 'text-font': BOLD,
        'text-size': ['interpolate', ['linear'], ['zoom'],
          6, ['match', ['get', 'class'], 'city', 13, 10],
          13, ['match', ['get', 'class'], 'city', 20, 'town', 17, 'locality', 11, 14]],
      },
      paint: text(0).paint,
    },
  ] as unknown as LayerSpecification[];

  const hidden = new Set([
    ...(show.hills ? [] : ['hills']),
    ...(show.zones ? [] : ['military-fill', 'military-edge', 'military-label', 'zone-hatch', 'zone-edge-label']),
    ...(show.camps ? [] : ['camp']),
    ...(show.water ? [] : ['water-sure', 'water-unverified']),
  ]);
  const shown = layers.filter((l) => !hidden.has(l.id));

  return {
    version: 8,
    glyphs: files.glyphs,
    sources: {
      map: { type: 'vector', url: files.map },
      terrain: { type: 'raster-dem', url: files.terrain, encoding: 'terrarium', tileSize: 512 },
    },
    layers: night ? shown.map(dim) : shown,
  };
}

/** Night maps keep every colour's meaning and only turn the ground and labels dark. */
function dim(layer: LayerSpecification): LayerSpecification {
  if (layer.id === 'paper') return { ...layer, paint: { 'background-color': '#14181a' } } as LayerSpecification;
  if (layer.id === 'land') return { ...layer, paint: { 'fill-color': '#1d2422', 'fill-opacity': 0.9 } } as LayerSpecification;
  // Symbols and the red zone edge keep their own colours at night.
  if (layer.type === 'symbol' && layer.layout?.['text-field'] && layer.id !== 'zone-edge-label') {
    return { ...layer, paint: { ...layer.paint, 'text-color': '#e6e9e7', 'text-halo-color': '#14181a' } } as LayerSpecification;
  }
  return layer;
}
