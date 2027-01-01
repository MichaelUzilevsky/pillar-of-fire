import {
  Camera, GeoJSONSource, Layer, Map, type CameraRef, type PressEvent,
} from '@maplibre/maplibre-react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { File, Paths } from 'expo-file-system';
import * as Location from 'expo-location';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, I18nManager, Pressable, ScrollView, StyleSheet, Text, View, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLOURS, pillarStyle } from '../map-style/style';
import { daylightMargin } from '../src/core/daylight';
import { climbStats, type Profile } from '../src/core/elevation';
import { cumulative, distance, lineLength, pointAt, type LngLat } from '../src/core/geo';
import { writeGpx, type TrackPoint } from '../src/core/gpx';
import { formatItm, formatLatLng } from '../src/core/grid';
import { findCrossings, type Crossing } from '../src/core/hazards';
import { remaining, wayBack } from '../src/core/navigate';
import { DEFAULT_WALKER, learnFactor, movingMinutes, walkingMinutes, type Walker } from '../src/core/walktime';
import { load, save, trackPoints } from '../src/data/db';
import { cleanAddress, installedPack, packDir, packFile, warningAreas } from '../src/data/pack';
import { useMyPosition } from '../src/data/position';
import { NoRouteError, NoRouterError, profileOf, routeBetween } from '../src/data/router';
import { begin, compass, current, finish, subscribe } from '../src/data/session';
import { language, t } from '../src/i18n';
import { MyPosition } from './MyPosition';
import { Button, C, Notice, ProfileChart, s, Stat } from './ui';

type Plan = { points: LngLat[]; segments: LngLat[][] };
const EMPTY: Plan = { points: [], segments: [] };
const ONLINE_FONTS = 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf';
const FOLLOW_ZOOM = 15;

// The map places its own controls and doesn't mirror them, unlike our buttons.
const START = I18nManager.isRTL ? 'right' : 'left';
const END = I18nManager.isRTL ? 'left' : 'right';
const fromSide = (top: number, side: 'left' | 'right', gap: number) =>
  (side === 'left' ? { top, left: gap } : { top, right: gap });

/** Off, centred on me with north up, or centred on me and turning with the phone. */
type Follow = 'off' | 'centre' | 'heading';

export function joinSegments(segments: LngLat[][]): LngLat[] {
  return segments.flatMap((seg, i) => (i ? seg.slice(1) : seg));
}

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

const KeepAwake = () => {
  useKeepAwake();
  return null;
};

async function shareGpx(name: string, points: TrackPoint[]) {
  const file = new File(Paths.cache, `${name}.gpx`);
  file.writeSync(writeGpx(name, points));
  await Sharing.shareAsync(file.uri, { UTI: 'com.topografix.gpx', mimeType: 'application/gpx+xml' });
}

const lineFeature = (line: LngLat[]) => ({
  type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: line },
});

export default function MapScreen({ packUrl, onOpenChecks }: { packUrl: string; onOpenChecks: () => void }) {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const built = installedPack()?.built;
  const mapStyle = useMapStyle(packUrl, built);

  const [plan, setPlan] = useState<Plan>(() => load<Plan>('plan') ?? EMPTY);
  const [trails, setTrails] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [crossings, setCrossings] = useState<Crossing[] | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const [follow, setFollow] = useState<Follow>('off');
  const [located, setLocated] = useState(false);
  const zoomNext = useRef(false);
  const [walker, setWalker] = useState<Walker>(() => load<Walker>('walker') ?? DEFAULT_WALKER);
  const [, redraw] = useState(0);
  useEffect(() => subscribe(() => redraw((n) => n + 1)), []);

  const live = current();
  const hiking = live?.session.kind === 'hike' && live.route ? { ...live, route: live.route } : null;
  const planned = useMemo(() => joinSegments(plan.segments), [plan]);
  const line = hiking ? hiking.route.line : planned;
  const shownProfile = hiking ? hiking.route.profile : profile;
  const cum = useMemo(() => cumulative(line), [line]);

  const positionFailed = useCallback((e: unknown) => setMessage(`${t.error}: ${String(e)}`), []);
  const me = useMyPosition(located, positionFailed);
  useEffect(() => {
    Location.getForegroundPermissionsAsync().then((p) => setLocated(p.granted), positionFailed);
  }, [positionFailed]);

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
      positionFailed(e);
    }
  };

  useEffect(() => {
    save('plan', plan);
    setProfile(null);
    setCrossings(null);
    setScrub(null);
    if (planned.length < 2) return;
    let stale = false;
    profileOf(planned).then((p) => !stale && setProfile(p)).catch((e) => console.warn('heights', e));
    warningAreas()
      .then((a) => !stale && setCrossings(a ? findCrossings(planned, a) : null))
      .catch((e) => console.warn('areas', e));
    return () => {
      stale = true;
    };
  }, [plan, planned, built]);

  const addPoint = useCallback(async (event: NativeSyntheticEvent<PressEvent>) => {
    const to = event.nativeEvent.lngLat;
    if (hiking || busy) return;
    setMessage(null);
    const from = plan.points.at(-1);
    if (!from) return setPlan({ points: [to], segments: [] });
    if (!trails) return setPlan({ points: [...plan.points, to], segments: [...plan.segments, [from, to]] });
    setBusy(true);
    try {
      let seg = await routeBetween(from, to);
      const points = [...plan.points];
      // The first point moves onto the trail. Later ones are joined up, so the route has no gaps.
      if (points.length === 1) points[0] = seg[0];
      else if (distance(from, seg[0]) > 1) seg = [from, ...seg];
      setPlan({ points: [...points, seg[seg.length - 1]], segments: [...plan.segments, seg] });
    } catch (e) {
      setMessage(e instanceof NoRouteError ? t.noRoute : e instanceof NoRouterError ? t.noRouter : `${t.error}: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  }, [plan, trails, busy, hiking]);

  const undo = () => {
    setMessage(null);
    setPlan((p) => (p.points.length <= 1 ? EMPTY
      : { points: p.points.slice(0, -1), segments: p.segments.slice(0, -1) }));
  };

  const start = async () => {
    setBusy(true);
    try {
      if (await begin('hike', { line: planned, profile })) {
        setLocated(true);
        zoomNext.current = true;
        setFollow('centre');
      } else setMessage(t.locationDenied);
    } catch (e) {
      setMessage(`${t.error}: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const stop = () =>
    Alert.alert(t.stopAsk, undefined, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.stop,
        onPress: async () => {
          const hike = current();
          const track = await finish();
          setFollow('off');
          if (track === null) return;
          const points = trackPoints(track);
          const p = hike?.route?.profile;
          // Only a completed route says anything about your pace on it.
          if (p && hike && hike.session.nav.along > 0.9 * p.at[p.at.length - 1]) {
            const next = { ...walker, factor: learnFactor(walker, movingMinutes(points), p) };
            save('walker', next);
            setWalker(next);
          }
          if (points.length > 1) await shareGpx(`pillar-of-fire-${new Date().toISOString().slice(0, 10)}`, points).catch(() => {});
        },
      },
    ]);

  const marker = scrub !== null && line.length > 1 ? pointAt(line, cum, scrub) : null;
  const points = {
    type: 'FeatureCollection' as const,
    features: (hiking ? [line[0], line[line.length - 1]] : plan.points).map((p, i) => ({
      type: 'Feature' as const, properties: { first: i === 0 }, geometry: { type: 'Point' as const, coordinates: p },
    })),
  };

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
          compassPosition={fromSide(insets.top + 112, END, 12)}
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
        <Pressable accessibilityRole="button" onPress={onOpenChecks} style={styles.chip}>
          <Text style={s.buttonText}>{t.offline}</Text>
        </Pressable>
        {mapStyle && (
          <Pressable accessibilityRole="button" onPress={locate} style={[styles.chip, follow !== 'off' && styles.chipOn]}>
            <Text style={[s.buttonText, follow !== 'off' && { color: '#fff' }]}>
              {follow === 'off' ? t.position : follow === 'centre' ? t.turnWithMe : t.northUp}
            </Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <ScrollView bounces={false} contentContainerStyle={{ gap: 12 }}>
          {message && <Notice danger>{message}</Notice>}
          {hiking ? (
            <Hiking live={hiking} walker={walker} onStop={stop} onScrub={setScrub} />
          ) : (
            <>
              {planned.length > 1 ? (
                <Planned line={planned} profile={shownProfile} crossings={crossings} walker={walker} onScrub={setScrub} />
              ) : (
                <Text style={s.body}>{busy ? t.routing : plan.points.length ? t.planNext : t.planHint}</Text>
              )}
              <View style={s.row}>
                <Button label={trails ? t.followTrails : t.freehand} busy={busy} onPress={() => setTrails(!trails)} />
                <Button label={t.undo} disabled={busy || !plan.points.length} onPress={undo} />
              </View>
              {planned.length > 1 && (
                <View style={s.row}>
                  <Button label={t.share} onPress={() => shareGpx('pillar-of-fire-plan', planned.map((point) => ({ point }))).catch(() => {})} />
                  <Button label={t.start} kind="main" disabled={busy} onPress={start} />
                </View>
              )}
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

function Planned({ line, profile, crossings, walker, onScrub }: {
  line: LngLat[]; profile: Profile | null; crossings: Crossing[] | null; walker: Walker; onScrub: (d: number | null) => void;
}) {
  const stats = useMemo(() => (profile ? climbStats(profile) : null), [profile]);
  const serious = crossings?.filter((c) => c.kind !== 'reserve') ?? [];
  const reserves = crossings?.filter((c) => c.kind === 'reserve') ?? [];
  const describe = (c: Crossing) =>
    t.hazardOn(t.hazard[c.kind], (language === 'he' ? c.name : c.name_en ?? c.name) ?? '', t.km(c.from));
  return (
    <>
      <View style={s.row}>
        <Stat label={t.distance} value={t.km(lineLength(line))} />
        {stats && <Stat label={t.climb} value={t.metres(stats.climb)} />}
        {stats && <Stat label={t.descent} value={t.metres(stats.descent)} />}
        {profile && <Stat label={t.walking} value={t.duration(walkingMinutes(profile, walker))} />}
      </View>
      {profile ? <ProfileChart profile={profile} onScrub={onScrub} /> : <Text style={s.caption}>{t.noHeights}</Text>}
      {serious.length > 0 && <Notice danger>{`${serious.map(describe).join('\n')}\n${t.hazardCheck}`}</Notice>}
      {reserves.length > 0 && <Text style={s.caption}>{reserves.map(describe).join('\n')}</Text>}
      {!crossings && <Notice danger>{t.hazardUnknown}</Notice>}
    </>
  );
}

function Hiking({ live, walker, onStop, onScrub }: {
  live: NonNullable<ReturnType<typeof current>> & { route: { line: LngLat[]; profile: Profile | null } };
  walker: Walker; onStop: () => void; onScrub: (d: number | null) => void;
}) {
  const { route, session, last } = live;
  const along = session.nav.along;
  const left = route.profile ? remaining(route.profile, along, walker) : null;
  const metres = Math.max(0, lineLength(route.line) - along);
  const now = new Date();
  const arrival = left && new Date(now.getTime() + left.minutes * 60_000);
  const late = left && daylightMargin(now, left.minutes, route.line[route.line.length - 1]) < 0;
  const back = session.nav.offRoute && last ? wayBack(route.line, last.point) : null;
  return (
    <>
      <KeepAwake />
      {back && <Notice danger>{`${t.offRoute}. ${t.wayBack(t.km(back.metres), compass(back.bearing))}`}</Notice>}
      {late && <Notice danger>{t.darkWarning}</Notice>}
      <View style={s.row}>
        <Stat label={t.left} value={t.km(metres)} />
        {left && <Stat label={t.climbLeft} value={t.metres(left.climb)} />}
        {arrival && <Stat label={t.arrive} value={arrival.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} />}
      </View>
      {route.profile && <ProfileChart profile={route.profile} at={along} onScrub={onScrub} />}
      {last ? (
        <Text selectable style={s.caption}>
          {`${t.position}: ${formatLatLng(last.point)}\n${t.grid}: ${formatItm(last.point)}`}
        </Text>
      ) : <Text style={s.caption}>{t.waitingGps}</Text>}
      <Button label={t.stop} kind="danger" onPress={onStop} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', end: 12, gap: 8, alignItems: 'flex-end' },
  chipOn: { backgroundColor: C.action },
  chip: {
    minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.card, justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  sheet: {
    backgroundColor: C.card, paddingHorizontal: 16, paddingTop: 16, maxHeight: '55%',
    borderTopWidth: 1, borderTopColor: C.line,
  },
});
