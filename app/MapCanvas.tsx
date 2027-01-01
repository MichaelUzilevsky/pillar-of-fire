import {
  Camera, GeoJSONSource, Images, Layer, Map, ViewAnnotation, type CameraRef, type PressEvent,
} from '@maplibre/maplibre-react-native';
import { useMemo, useState, type ReactNode, type Ref } from 'react';
import { I18nManager, Text, View, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F } from './fonts';
import { COLOURS, pillarStyle, type Labels, type Layers } from '../map-style/style';
import { gradeAt, gradeClass, type Grade, type Profile } from '../src/core/elevation';
import { cumulative, distance, pointAt, type LngLat } from '../src/core/geo';
import { scaleBar } from '../src/core/scale';
import type { Prefs } from '../src/core/prefs';
import type { Cache, Pin } from '../src/core/trek';
import { cleanAddress, packDir, packFile } from '../src/data/pack';
import type { MyPosition as Position } from '../src/data/position';
import { language, t } from '../src/i18n';
import { MyPosition } from './MyPosition';
import { C, isNight } from './theme';
import { s } from './ui';

const ONLINE_FONTS = 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf';
const STILL_M = 10;
const IMAGES = {
  hatch: require('../assets/hatch.png'),
  'water-sure': require('../assets/map/water-sure.png'),
  'water-unverified': require('../assets/map/water-unverified.png'),
  'water-checked': require('../assets/map/water-checked.png'),
  camp: require('../assets/map/camp.png'),
};
const SCALE_POINTS = 110;
const ROUTE = isNight ? COLOURS.routeNight : COLOURS.route;

// The map places its own controls and doesn't mirror them, unlike our buttons.
const START = I18nManager.isRTL ? 'right' : 'left';
const END = I18nManager.isRTL ? 'left' : 'right';
const fromSide = (top: number, side: 'left' | 'right', gap: number) =>
  (side === 'left' ? { top, left: gap } : { top, right: gap });

export const mapLabels = (prefs: Prefs): Labels => (prefs.mapLabels === 'match' ? language : prefs.mapLabels);

export function useMapStyle(packUrl: string, built: string | undefined, labels: Labels, layers: Layers) {
  return useMemo(() => {
    const look = { labels, layers, night: isNight };
    if (built) {
      const fonts = packDir('fonts').uri.replace(/\/$/, '');
      return pillarStyle({
        map: `pmtiles://${packFile('map.pmtiles').uri}`,
        terrain: `pmtiles://${packFile('terrain.pmtiles').uri}`,
        glyphs: `${fonts}/{fontstack}/{range}.pbf`,
      }, look);
    }
    const base = cleanAddress(packUrl);
    return base
      ? pillarStyle({ map: `pmtiles://${base}/map.pmtiles`, terrain: `pmtiles://${base}/terrain.pmtiles`, glyphs: ONLINE_FONTS }, look)
      : null;
  }, [packUrl, built, labels, layers]);
}

const feature = <P extends object>(line: LngLat[], properties: P) => ({
  type: 'Feature' as const, properties, geometry: { type: 'LineString' as const, coordinates: line },
});
const collection = <T,>(features: T[]) => ({ type: 'FeatureCollection' as const, features });

export function bounds(line: LngLat[]): [number, number, number, number] {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of line) [w, s, e, n] = [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)];
  return [w, s, e, n];
}

const GRADE_COLOURS: Record<Grade, string> = { gentle: '#1f5c45', steep: '#d97706', 'very-steep': '#c92a2a' };

/** The route cut into short pieces, each coloured by how steep it is. */
function gradePieces(line: LngLat[], profile: Profile) {
  const cum = cumulative(line);
  return collection(line.slice(1).map((to, i) => feature([line[i], to], {
    colour: GRADE_COLOURS[gradeClass(gradeAt(profile, (cum[i] + cum[i + 1]) / 2))],
  })));
}

const round = { 'line-cap': 'round' as const, 'line-join': 'round' as const };

/** Always left to right, in round metric steps whatever the phone's region. */
function ScaleBar({ zoom, latitude, top, bottom }: { zoom: number; latitude: number; top?: number; bottom?: number }) {
  const { metres, width } = scaleBar(zoom, latitude, SCALE_POINTS);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top, bottom, start: 44, direction: 'ltr', alignItems: 'flex-start' }}>
      <Text style={[s.caption, { marginTop: 0, color: C.ink, backgroundColor: C.card, paddingHorizontal: 4, borderRadius: 4,
        writingDirection: language === 'he' ? 'rtl' : 'ltr' }]}>
        {metres < 1000 ? t.metres(metres) : t.wholeKm(metres / 1000)}
      </Text>
      <View style={{ width, height: 6, borderWidth: 2, borderTopWidth: 0, borderColor: C.ink }} />
    </View>
  );
}

/** The planned route: a hollow double-edged corridor, so painted trail colours show through it. */
function Route({ line, segments, off }: { line: LngLat[]; segments: LngLat[][]; off: boolean[] }) {
  const parts = segments.length ? segments.map((seg, i) => feature(seg, { off: !!off[i] })) : [feature(line, { off: false })];
  return (
    <GeoJSONSource id="route" data={collection(parts)}>
      <Layer id="route-fill" type="line" filter={['!', ['get', 'off']]} layout={round}
        paint={{ 'line-color': ROUTE, 'line-width': 10, 'line-opacity': 0.22 }} />
      <Layer id="route-edges" type="line" filter={['!', ['get', 'off']]} layout={round}
        paint={{ 'line-color': ROUTE, 'line-width': 2, 'line-gap-width': 9 }} />
      <Layer id="route-off" type="line" filter={['get', 'off']} layout={round}
        paint={{ 'line-color': ROUTE, 'line-width': 4, 'line-dasharray': [1.5, 1.5] }} />
      <Layer id="route-off-label" type="symbol" filter={['get', 'off']}
        layout={{ 'symbol-placement': 'line-center', 'text-field': t.offTrail, 'text-font': ['Noto Sans Medium'], 'text-size': 12, 'text-offset': [0, -1] }}
        paint={{ 'text-color': ROUTE, 'text-halo-color': isNight ? C.sheet : COLOURS.halo, 'text-halo-width': 1.6 }} />
    </GeoJSONSource>
  );
}

const Dot = ({ label, colour, hollow }: { label: string; colour: string; hollow?: boolean }) => (
  <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{
      minWidth: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: colour,
      backgroundColor: hollow ? '#ffffff' : colour, alignItems: 'center', justifyContent: 'center',
    }}>
      <Text style={[s.caption, { marginTop: 0, fontFamily: F.bold, color: hollow ? colour : '#ffffff' }]}>{label}</Text>
    </View>
  </View>
);

export type Canvas = {
  mapStyle: NonNullable<ReturnType<typeof useMapStyle>>;
  camera: Ref<CameraRef>;
  line: LngLat[];
  segments?: LngLat[][];
  off?: boolean[];
  /** Colours the route by steepness when given. */
  grade?: Profile | null;
  waypoints?: LngLat[];
  onDragPoint?: (index: number, to: LngLat) => void;
  /** One on the middle of each leg: dragging it bends the route through a new point. */
  handles?: LngLat[];
  onDragHandle?: (leg: number, to: LngLat) => void;
  caches?: Cache[];
  /** Sources you saw water in recently. */
  checked?: LngLat[];
  /** How far down the scale bar sits; under the search bar unless given. */
  /** Puts the scale bar this far above the bottom instead. */
  scaleBottom?: number;
  scaleTop?: number;
  pins?: Pin[];
  back?: { line: LngLat[]; trail: boolean } | null;
  marker?: LngLat | null;
  me?: Position | null;
  fps?: number;
  onPress?: (point: LngLat) => void;
  onZoom?: (zoom: number) => void;
  onUserMove?: () => void;
  /** The camera ignores moves until the map has loaded. */
  onReady?: () => void;
  onFail?: () => void;
  children?: ReactNode;
};

export function MapCanvas(p: Canvas) {
  const insets = useSafeAreaInsets();
  const ends = [p.line[0], p.line[p.line.length - 1]].filter(Boolean);
  const [view, setView] = useState({ zoom: p.line.length ? 13 : 8, latitude: p.line[0]?.[1] ?? 31.5 });
  return (
    <View style={{ flex: 1 }}>
    <Map
      style={{ flex: 1 }}
      mapStyle={p.mapStyle}
      preferredFramesPerSecond={p.fps}
      onPress={(e: NativeSyntheticEvent<PressEvent>) => p.onPress?.(e.nativeEvent.lngLat)}
      onRegionWillChange={(e) => {
        if (e.nativeEvent.userInteraction) p.onUserMove?.();
      }}
      onRegionDidChange={(e) => {
        const { zoom, center } = e.nativeEvent;
        setView({ zoom, latitude: center[1] });
        p.onZoom?.(zoom);
      }}
      onDidFinishLoadingMap={p.onReady}
      onDidFailLoadingMap={p.onFail}
      logo={false}
      attributionPosition={fromSide(insets.top + 128, START, 8)}
      compassPosition={fromSide(insets.top + 190, END, 12)}
      scaleBar={false}
    >
      <Camera ref={p.camera} initialViewState={{ center: p.line[0] ?? [35.1, 31.5], zoom: p.line.length ? 13 : 8 }} />
      <Images images={IMAGES} />
      {p.line.length > 1 && <Route line={p.line} segments={p.segments ?? []} off={p.off ?? []} />}
      {p.line.length > 1 && p.grade && (
        <GeoJSONSource id="grade" data={gradePieces(p.line, p.grade)}>
          <Layer id="grade-line" type="line" layout={round} paint={{ 'line-color': ['get', 'colour'], 'line-width': 5 }} />
        </GeoJSONSource>
      )}
      {p.back && p.back.line.length > 1 && (
        <GeoJSONSource id="back" data={feature(p.back.line, {})}>
          {/* Dashes are a trail to follow; sparse dots are only a direction. */}
          <Layer id="back-line" type="line" layout={round}
            paint={{ 'line-color': '#c92a2a', 'line-width': 4, 'line-dasharray': p.back.trail ? [2, 1.5] : [0.1, 3] }} />
        </GeoJSONSource>
      )}
      {!p.waypoints && ends.length > 0 && (
        <GeoJSONSource id="ends" data={collection(ends.map((point, i) => ({
          type: 'Feature' as const, properties: { first: i === 0 }, geometry: { type: 'Point' as const, coordinates: point },
        })))}>
          <Layer id="ends-dot" type="circle" paint={{
            'circle-radius': 7, 'circle-stroke-width': 3, 'circle-stroke-color': COLOURS.accent,
            'circle-color': ['case', ['get', 'first'], COLOURS.accent, '#ffffff'],
          }} />
        </GeoJSONSource>
      )}
      {/* An imported route has a thousand points on its line but only its two ends as waypoints. */}
      {p.waypoints?.map((point, i) => (
        <ViewAnnotation key={`point-${i}-${point.join()}`} id={`point-${i}`} lngLat={point}
          draggable={!!p.onDragPoint} onDragEnd={(e) => p.onDragPoint?.(i, e.nativeEvent.lngLat)}>
          <Dot label={String(i + 1)} colour={COLOURS.accent} hollow={i > 0} />
        </ViewAnnotation>
      ))}
      {p.handles?.map((point, i) => (
        <ViewAnnotation key={`bend-${i}-${point.join()}`} id={`bend-${i}`} lngLat={point} draggable
          // Holding a handle without moving it still ends a "drag": that must not add a point.
          onDragEnd={(e) => { if (distance(point, e.nativeEvent.lngLat) > STILL_M) p.onDragHandle?.(i, e.nativeEvent.lngLat); }}>
          <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: COLOURS.accent, backgroundColor: '#ffffff' }} />
          </View>
        </ViewAnnotation>
      ))}
      {p.checked && p.checked.length > 0 && (
        <GeoJSONSource id="checked" data={collection(p.checked.map((point) => ({
          type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: point },
        })))}>
          <Layer id="checked-icon" type="symbol" layout={{ 'icon-image': 'water-checked', 'icon-allow-overlap': true }} />
        </GeoJSONSource>
      )}
      {p.caches?.map((c) => (
        <ViewAnnotation key={c.id} id={c.id} lngLat={c.point}>
          <Dot label={`${c.litres}L`} colour={C.water} hollow={!c.confirmed} />
        </ViewAnnotation>
      ))}
      {p.pins?.map((pin) => (
        <ViewAnnotation key={pin.id} id={pin.id} lngLat={pin.point}>
          <Dot label={pin.kind === 'trailhead' ? 'P' : '↗'} colour="#5f3dc4" />
        </ViewAnnotation>
      ))}
      {p.marker && (
        <GeoJSONSource id="scrub" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p.marker } }}>
          <Layer id="scrub-dot" type="circle" paint={{
            'circle-radius': 8, 'circle-color': COLOURS.ink, 'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff',
          }} />
        </GeoJSONSource>
      )}
      {p.me && <MyPosition {...p.me} />}
      {p.children}
    </Map>
    <ScaleBar {...view} bottom={p.scaleBottom}
      top={p.scaleBottom === undefined ? p.scaleTop ?? insets.top + 156 : undefined} />
    </View>
  );
}

/** Metres shown by a finger's width at this zoom, for tapping on places. */
export const tapReach = (zoom: number, lat: number) => (24 * 78_271.5 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
export const distanceTo = (from: LngLat, to: LngLat) => t.distanceFromYou(t.km(distance(from, to)));
export const pointOn = (line: LngLat[], along: number) => pointAt(line, cumulative(line), along);
