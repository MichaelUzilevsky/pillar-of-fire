import {
  Camera, GeoJSONSource, Layer, Map, type CameraRef, type PressEvent,
} from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, I18nManager, Pressable, ScrollView, StyleSheet, Text, View, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLOURS, pillarStyle } from '../map-style/style';
import { cumulative, distance, pointAt, type LngLat } from '../src/core/geo';
import { writeGpx } from '../src/core/gpx';
import type { Prefs } from '../src/core/prefs';
import { canUndo, trekLine, trekToGpx, type Trek } from '../src/core/trek';
import { learnFactor, movingMinutes } from '../src/core/walktime';
import { trackPoints } from '../src/data/db';
import { cleanAddress, installedPack, packDir, packFile } from '../src/data/pack';
import { useMyPosition } from '../src/data/position';
import { loadPrefs, savePrefs } from '../src/data/prefs';
import { NoRouteError, NoRouterError, routeBetween } from '../src/data/router';
import { begin, current, finish, restartGps, subscribe } from '../src/data/session';
import { shareGpx } from '../src/data/share';
import { emptyTrek } from '../src/data/treks';
import { language, t } from '../src/i18n';
import { placeName } from '../src/i18n/format';
import { EmergencyCard } from './EmergencyCard';
import { HikePanel, type Hike } from './HikePanel';
import { MyPosition } from './MyPosition';
import { PlanPanel } from './PlanPanel';
import { SettingsScreen } from './SettingsScreen';
import { TrekDetails } from './TrekDetails';
import { TreksScreen } from './TreksScreen';
import { Button, C, Notice, s } from './ui';
import { usePlan } from './usePlan';
import { useWayBack } from './useWayBack';

const ONLINE_FONTS = 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf';
const FOLLOW_ZOOM = 15;

// The map places its own controls and doesn't mirror them, unlike our buttons.
const START = I18nManager.isRTL ? 'right' : 'left';
const END = I18nManager.isRTL ? 'left' : 'right';
const fromSide = (top: number, side: 'left' | 'right', gap: number) =>
  (side === 'left' ? { top, left: gap } : { top, right: gap });

/** Off, centred on me with north up, or centred on me and turning with the phone. */
type Follow = 'off' | 'centre' | 'heading';
type Open = 'details' | 'treks' | 'settings' | 'emergency' | null;

function useMapStyle(packUrl: string, built: string | undefined) {
  return useMemo(() => {
    if (built) {
      const fonts = packDir('fonts').uri.replace(/\/$/, '');
      return pillarStyle({
        map: `pmtiles://${packFile('map.pmtiles').uri}`,
        terrain: `pmtiles://${packFile('terrain.pmtiles').uri}`,
        glyphs: `${fonts}/{fontstack}/{range}.pbf`,
      }, language);
    }
    const base = cleanAddress(packUrl);
    return base
      ? pillarStyle({ map: `pmtiles://${base}/map.pmtiles`, terrain: `pmtiles://${base}/terrain.pmtiles`, glyphs: ONLINE_FONTS }, language)
      : null;
  }, [packUrl, built]);
}

const lineFeature = (line: LngLat[]) => ({
  type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: line },
});

function bounds(line: LngLat[]): [number, number, number, number] {
  const xs = line.map((p) => p[0]);
  const ys = line.map((p) => p[1]);
  const min = (a: number[]) => a.reduce((x, y) => Math.min(x, y));
  const max = (a: number[]) => a.reduce((x, y) => Math.max(x, y));
  return [min(xs), min(ys), max(xs), max(ys)];
}

export default function MapScreen({ packUrl, onOpenChecks }: { packUrl: string; onOpenChecks: () => void }) {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const built = installedPack()?.built;
  const mapStyle = useMapStyle(packUrl, built);

  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [open, setOpen] = useState<Open>(null);
  const [trails, setTrails] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const [follow, setFollow] = useState<Follow>('off');
  const [located, setLocated] = useState(false);
  const zoomNext = useRef(false);
  const [, redraw] = useState(0);
  useEffect(() => subscribe(() => redraw((n) => n + 1)), []);

  const failed = useCallback((e: unknown) => setMessage(`${t.error}: ${String(e)}`), []);
  const plan = usePlan(built, prefs, failed);

  const live = current();
  const hike: Hike | null = live?.session.kind === 'hike' && live.route ? { ...live, route: live.route } : null;
  const line = hike ? hike.route.line : plan.line;
  const cum = useMemo(() => cumulative(line), [line]);
  const back = useWayBack(hike, prefs.maxDifficulty);

  const me = useMyPosition(located, failed);
  useEffect(() => {
    Location.getForegroundPermissionsAsync().then((p) => setLocated(p.granted), failed);
  }, [failed]);

  useEffect(() => {
    if (follow === 'off' || !me) return;
    camera.current?.easeTo({
      center: me.point,
      bearing: follow === 'heading' ? me.heading ?? 0 : 0,
      ...(zoomNext.current && { zoom: FOLLOW_ZOOM }),
      duration: 500,
    });
    zoomNext.current = false;
  }, [follow, me?.point, me?.heading]);

  const locate = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return setMessage(t.locationDenied);
      setLocated(true);
      zoomNext.current = follow === 'off';
      setFollow(follow === 'centre' ? 'heading' : 'centre');
    } catch (e) {
      failed(e);
    }
  };

  const addPoint = useCallback(async (event: NativeSyntheticEvent<PressEvent>) => {
    const to = event.nativeEvent.lngLat;
    const asked = plan.trek;
    const { points, segments } = asked;
    if (hike || busy) return;
    setMessage(null);
    setScrub(null);
    const from = points.at(-1);
    if (!from) return plan.redraw(asked, { points: [to], segments: [] });
    if (!trails) return plan.redraw(asked, { points: [...points, to], segments: [...segments, [from, to]] });
    setBusy(true);
    try {
      let seg = await routeBetween(from, to, prefs.maxDifficulty);
      // The first point moves onto the trail. Later ones are joined up, so the route has no gaps.
      const kept = points.length === 1 ? [seg[0]] : points;
      if (points.length > 1 && distance(from, seg[0]) > 1) seg = [from, ...seg];
      plan.redraw(asked, { points: [...kept, seg[seg.length - 1]], segments: [...segments, seg] });
    } catch (e) {
      if (e instanceof NoRouteError) setMessage(t.noRoute);
      else if (e instanceof NoRouterError) setMessage(t.noRouter);
      else failed(e);
    } finally {
      setBusy(false);
    }
  }, [plan, trails, busy, hike, prefs.maxDifficulty, failed]);

  const undo = () => {
    setMessage(null);
    const { points, segments } = plan.trek;
    plan.redraw(plan.trek, points.length <= 1 ? { points: [], segments: [] }
      : { points: points.slice(0, -1), segments: segments.slice(0, -1) });
  };

  const show = (trek: Trek) => {
    plan.setTrek(trek);
    setOpen(null);
    setFollow('off');
    const route = trekLine(trek);
    if (route.length > 1) {
      camera.current?.fitBounds(bounds(route), { padding: { top: 120, bottom: 40, left: 40, right: 40 }, duration: 600 });
    }
  };

  const change = (next: Prefs) => {
    savePrefs(next);
    setPrefs(next);
  };

  const toggleSaver = () => {
    change({ ...prefs, batterySaver: !prefs.batterySaver });
    restartGps().catch(failed);
  };

  const share = () => {
    const nights = plan.days.slice(0, -1).map((day, i) => ({
      point: pointAt(plan.line, cum, day.to), name: (day.camp && placeName(day.camp)) || t.dayN(i + 1),
    }));
    const name = plan.trek.name || t.untitled;
    shareGpx(name, trekToGpx({ ...plan.trek, name }, nights)).catch(failed);
  };

  const start = async () => {
    setBusy(true);
    try {
      const dayEnds = plan.days.map((day) => day.to);
      if (await begin('hike', { line: plan.line, profile: plan.profile ?? null, dayEnds })) {
        setLocated(true);
        zoomNext.current = true;
        setFollow('centre');
      } else setMessage(t.locationDenied);
    } catch (e) {
      failed(e);
    } finally {
      setBusy(false);
    }
  };

  const finishHike = async () => {
    const ended = current();
    const track = await finish();
    setFollow('off');
    if (track === null) return;
    const points = trackPoints(track);
    const p = ended?.route?.profile;
    // Only a completed route says anything about your pace on it.
    if (p && ended && ended.session.nav.along > 0.9 * p.at[p.at.length - 1]) {
      change({ ...prefs, walker: { ...prefs.walker, factor: learnFactor(prefs.walker, movingMinutes(points), p) } });
    }
    if (points.length > 1) {
      const name = `pillar-of-fire-${new Date().toISOString().slice(0, 10)}`;
      await shareGpx(name, writeGpx(name, points));
    }
  };

  const stop = () =>
    Alert.alert(t.stopAsk, undefined, [
      { text: t.cancel, style: 'cancel' },
      { text: t.stop, onPress: () => void finishHike().catch(failed) },
    ]);

  const marker = scrub !== null && line.length > 1 ? pointAt(line, cum, scrub) : null;
  const points = {
    type: 'FeatureCollection' as const,
    features: (hike || plan.trek.points.length < 1 ? [line[0], line[line.length - 1]].filter(Boolean) : plan.trek.points)
      .map((p, i) => ({
        type: 'Feature' as const, properties: { first: i === 0 }, geometry: { type: 'Point' as const, coordinates: p },
      })),
  };
  const chip = (label: string, onPress: () => void, style?: 'on' | 'danger') => (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={[styles.chip, style === 'on' && styles.chipOn, style === 'danger' && styles.chipDanger]}>
      <Text style={[s.buttonText, style && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: COLOURS.paper }}>
      {mapStyle ? (
        <Map
          key={built ?? 'online'}
          style={{ flex: 1 }}
          mapStyle={mapStyle}
          onPress={addPoint}
          onRegionWillChange={(e) => {
            if (e.nativeEvent.userInteraction) setFollow('off');
          }}
          onDidFailLoadingMap={() => setMessage(t.error)}
          logo={false}
          attributionPosition={fromSide(insets.top + 8, START, 8)}
          compassPosition={fromSide(insets.top + 272, END, 12)}
          scaleBar
          scaleBarPosition={fromSide(insets.top + 8, START, 44)}
        >
          <Camera
            ref={camera}
            initialViewState={{ center: line[0] ?? [35.1, 31.5], zoom: line.length ? 13 : 8 }}
          />
          {line.length > 1 && (
            <GeoJSONSource id="route" data={lineFeature(line)}>
              <Layer id="route-halo" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                paint={{ 'line-color': '#ffffff', 'line-width': 9 }} />
              <Layer id="route-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                paint={{ 'line-color': COLOURS.route, 'line-width': 5 }} />
            </GeoJSONSource>
          )}
          {back && back.line.length > 1 && (
            <GeoJSONSource id="back" data={lineFeature(back.line)}>
              {/* Dashes are a trail to follow; sparse dots are only a direction. */}
              <Layer id="back-line" type="line" layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                paint={{ 'line-color': C.danger, 'line-width': 4, 'line-dasharray': back.trail ? [2, 1.5] : [0.1, 3] }} />
            </GeoJSONSource>
          )}
          {points.features.length > 0 && (
            <GeoJSONSource id="points" data={points}>
              <Layer id="points-dot" type="circle" paint={{
                'circle-radius': 7, 'circle-stroke-width': 3, 'circle-stroke-color': COLOURS.route,
                'circle-color': ['case', ['get', 'first'], COLOURS.route, '#ffffff'],
              }} />
            </GeoJSONSource>
          )}
          {marker && (
            <GeoJSONSource id="scrub" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: marker } }}>
              <Layer id="scrub-dot" type="circle" paint={{
                'circle-radius': 8, 'circle-color': COLOURS.ink, 'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff',
              }} />
            </GeoJSONSource>
          )}
          {me && <MyPosition {...me} />}
        </Map>
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', padding: 32 }}><Text style={s.heading}>{t.mapMissing}</Text></View>
      )}

      <View style={[styles.top, { top: insets.top + 8 }]}>
        {chip(t.treks, () => setOpen('treks'))}
        {chip(t.offline, onOpenChecks)}
        {chip(t.settings, () => setOpen('settings'))}
        {mapStyle && chip(follow === 'off' ? t.position : follow === 'centre' ? t.turnWithMe : t.northUp, locate,
          follow === 'off' ? undefined : 'on')}
        {chip(t.emergency, () => setOpen('emergency'), 'danger')}
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <ScrollView bounces={false} contentContainerStyle={{ gap: 12 }}>
          {message && <Notice danger>{message}</Notice>}
          {hike ? (
            <HikePanel hike={hike} straightBack={!!back && !back.trail} prefs={prefs} places={plan.places} onScrub={setScrub} onSaver={toggleSaver} onStop={stop} />
          ) : (
            <>
              {plan.line.length > 1 ? (
                <PlanPanel plan={plan} walker={prefs.walker} onScrub={setScrub} starting={busy}
                  onDetails={() => setOpen('details')} onShare={share} onStart={start} />
              ) : (
                <Text style={s.body}>{busy ? t.routing : plan.trek.points.length ? t.planNext : t.planHint}</Text>
              )}
              <View style={s.row}>
                <Button label={trails ? t.followTrails : t.freehand} busy={busy} onPress={() => setTrails(!trails)} />
                <Button label={t.undo} disabled={busy || !canUndo(plan.trek)} onPress={undo} />
              </View>
            </>
          )}
        </ScrollView>
      </View>

      {open === 'details' && <TrekDetails plan={plan} prefs={prefs} onClose={() => setOpen(null)} />}
      {open === 'treks' && (
        <TreksScreen current={plan.trek} onOpen={show} onNew={() => show(emptyTrek())} onClose={() => setOpen(null)} />
      )}
      {open === 'settings' && <SettingsScreen prefs={prefs} onChange={change} onClose={() => setOpen(null)} />}
      {open === 'emergency' && <EmergencyCard onClose={() => setOpen(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', end: 12, gap: 8, alignItems: 'flex-end' },
  chipOn: { backgroundColor: C.action },
  chipDanger: { backgroundColor: C.danger },
  chip: {
    minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.card, justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  sheet: {
    backgroundColor: C.card, paddingHorizontal: 16, paddingTop: 16, maxHeight: '55%',
    borderTopWidth: 1, borderTopColor: C.line,
  },
});
