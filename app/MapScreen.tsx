import type { CameraRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLOURS, DEFAULT_LAYERS, type Layers } from '../map-style/style';
import { lineLength, type LngLat } from '../src/core/geo';
import { nearestPlace, recentCheck, type Place } from '../src/core/places';
import type { NavMode, Prefs } from '../src/core/prefs';
import { dayKey } from '../src/core/weather';
import { installedPack, packSearch, type SearchEntry } from '../src/data/pack';
import { useMyPosition } from '../src/data/position';
import { begin, current, restartGps, subscribe } from '../src/data/session';
import { emptyTrek, newId, waterChecks } from '../src/data/treks';
import { t } from '../src/i18n';
import { finishHike } from './finishHike';
import type { Finished } from './HikeSummary';
import { bounds, mapLabels, MapCanvas, pointOn, tapReach, useMapStyle } from './MapCanvas';
import { Chip, MapHome, SosButton, type Hit } from './MapHome';
import { NavBanner } from './NavBanner';
import { NavPanel } from './NavPanel';
import { MapControls, RoundButton } from './MapControls';
import { PlaceCard } from './PlaceCard';
import { PlanHeader, type Insert } from './PlanHeader';
import { PlanPanel, type Tool } from './PlanPanel';
import { PlanSheet } from './PlanSheet';
import { C, SHADOW } from './theme';
import { TrekBrief } from './TrekBrief';
import { UltraNav } from './UltraNav';
import { Button, Notice, s } from './ui';
import { useHikeFacts, type Hike } from './useHikeFacts';
import type { PlanState } from './usePlan';
import { useWayBack, type WayBack } from './useWayBack';

const FOLLOW_ZOOM = 15;
const BALANCED_FPS = 15;

/** Off, centred on me with north up, or centred on me and turning with the phone. */
type Follow = 'off' | 'centre' | 'heading';
export type MapMode = 'home' | 'plan' | 'brief';

type Props = {
  packUrl: string; prefs: Prefs; onPrefs: (next: Prefs) => void; plan: PlanState;
  mode: MapMode; onMode: (mode: MapMode) => void; onSos: () => void; onFinished: (done: Finished) => void;
};

/** Facts are a hook, so the walking screens are their own component, mounted only during a hike. */
function Walking({ hike, map, prefs, onPrefs, plan, message, controls, back, onScrub, onNavMode, onRouteBack, onStop, onSos }: {
  hike: Hike; map: React.ReactNode; prefs: Prefs; onPrefs: (next: Prefs) => void; plan: PlanState; message: string | null;
  /** The buttons down the far side of the map: layers, orientation and zoom. */
  controls: React.ReactNode; back: WayBack | null;
  onScrub: (d: number | null) => void; onNavMode: (mode: NavMode) => void; onRouteBack: () => void;
  onStop: () => void; onSos: () => void;
}) {
  const insets = useSafeAreaInsets();
  const facts = useHikeFacts(hike, prefs, plan.places);
  if (prefs.navMode === 'ultra') {
    return <UltraNav hike={hike} facts={facts} back={back} onSos={onSos} onNormal={() => onNavMode('normal')} onStop={onStop} />;
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {map}
        <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, start: 12, end: 12, gap: 8 }}>
          <NavBanner facts={facts} hike={hike} straightBack={!!back && !back.trail} onRouteBack={onRouteBack} />
          {message && <Notice tone="danger">{message}</Notice>}
          <View pointerEvents="box-none" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ alignItems: 'flex-start', gap: 8 }}>
              <SosButton onPress={onSos} />
              {/* A row, so the button's flexGrow acts on its width and not its height. */}
              <View style={{ flexDirection: 'row' }}>
                <Button label={`${t.power}: ${t.modes[prefs.navMode]}`}
                  onPress={() => onNavMode(prefs.navMode === 'normal' ? 'balanced' : 'ultra')} />
              </View>
            </View>
            {controls}
          </View>
        </View>
      </View>
      <PlanSheet initial={0}>
        <NavPanel hike={hike} facts={facts} prefs={prefs} onVoice={(voice) => onPrefs({ ...prefs, voice })}
          onNavMode={onNavMode} onScrub={onScrub} onStop={onStop} />
      </PlanSheet>
    </View>
  );
}

export function MapScreen({ packUrl, prefs, onPrefs, plan, mode, onMode, onSos, onFinished }: Props) {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const built = installedPack()?.built;
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS);
  const walking = current()?.session.kind === 'hike';
  const balanced = walking && prefs.navMode !== 'normal';
  const shownLayers = useMemo(() => (balanced ? { ...layers, hills: false } : layers), [layers, balanced]);
  const labels = mapLabels(prefs);
  const mapStyle = useMapStyle(packUrl, built, labels, shownLayers);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const [follow, setFollow] = useState<Follow>('off');
  const [located, setLocated] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [index, setIndex] = useState<SearchEntry[]>([]);
  const [snap, setSnap] = useState(true);
  const [tool, setTool] = useState<Tool>(null);
  const [grade, setGrade] = useState(false);
  const [insert, setInsert] = useState<Insert>('end');
  const [sheetFull, setSheetFull] = useState(false);
  const [layering, setLayering] = useState(false);
  const zoom = useRef(8);
  const zoomNext = useRef(false);
  /** Counts map loads: each new map has to be centred again. */
  const [loads, setLoads] = useState(0);
  const [, redraw] = useState(0);
  useEffect(() => subscribe(() => redraw((n) => n + 1)), []);

  const failed = useCallback((e: unknown) => setMessage(`${t.error}: ${String(e)}`), []);
  const live = current();
  const hike: Hike | null = live?.session.kind === 'hike' && live.route ? { ...live, route: live.route } : null;
  const line = hike ? hike.route.line : plan.line;
  const back = useWayBack(hike, prefs.maxDifficulty);

  const me = useMyPosition(located, failed);
  useEffect(() => {
    Location.getForegroundPermissionsAsync().then((p) => setLocated(p.granted), failed);
  }, [failed]);
  useEffect(() => {
    packSearch().then(setIndex, failed);
  }, [built, failed]);

  const fit = (route: LngLat[]) => {
    if (route.length > 1) {
      camera.current?.fitBounds(bounds(route), { padding: { top: mode === 'home' ? 160 : 80, bottom: 40, left: 40, right: 40 }, duration: 600 });
    }
  };
  // Another trek was opened, here or on the Treks tab.
  useEffect(() => fit(plan.line), [plan.trek.id]);

  useEffect(() => {
    if (follow === 'off' || !me) return;
    camera.current?.easeTo({
      center: me.point,
      bearing: follow === 'heading' ? me.heading ?? 0 : 0,
      ...(zoomNext.current && { zoom: FOLLOW_ZOOM }),
      duration: 500,
    });
    zoomNext.current = false;
  }, [follow, me?.point, me?.heading, loads]);
  // The planner's sheet covers half the map, so the route is fitted into what is left.
  useEffect(() => {
    if (mode === 'plan') fit(plan.line);
  }, [mode]);

  // A hike starts, or is recovered after a relaunch, with the map following the hiker.
  useEffect(() => {
    if (!walking) return;
    zoomNext.current = true;
    setFollow('centre');
  }, [walking]);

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

  const press = (point: LngLat) => {
    if (hike) return;
    setScrub(null);
    if (mode === 'home') {
      return setPlace(nearestPlace(plan.places ?? [], point, tapReach(zoom.current, point[1])));
    }
    if (tool === 'cache') {
      const cache = { id: newId(), point, litres: 2, date: dayKey(new Date()), confirmed: false };
      plan.setTrek((old) => ({ ...old, caches: [...(old.caches ?? []), cache] }));
    } else if (tool) {
      const pin = { id: newId(), point, kind: tool, text: '' };
      plan.setTrek((old) => ({ ...old, pins: [...(old.pins ?? []), pin] }));
    } else if (insert === 'along' && plan.trek.points.length > 1) return void plan.insert(point);
    else return void plan.add(point, snap);
    setTool(null);
  };

  const hit = (found: Hit) => {
    if (found.trek) {
      plan.open(found.trek);
      return onMode('brief');
    }
    setFollow('off');
    setPlace(found.place ?? null);
    camera.current?.easeTo({ center: found.point, zoom: FOLLOW_ZOOM, duration: 600 });
  };

  const startHere = () => {
    if (!place) return;
    const point = place.point;
    plan.open({ ...emptyTrek(), points: [point] });
    setPlace(null);
    onMode('plan');
  };

  const start = async () => {
    setBusy(true);
    try {
      const route = { points: plan.trek.points, line: plan.line, profile: plan.profile ?? null, dayEnds: plan.days.map((d) => d.to), caches: plan.trek.caches };
      if (await begin('hike', route)) {
        setLocated(true);
        onMode('home');
      } else Alert.alert(t.locationDenied);
    } catch (e) {
      Alert.alert(t.error, String(e));
    } finally {
      setBusy(false);
    }
  };

  const end = async () => {
    const done = await finishHike(prefs.walker);
    setFollow('off');
    if (done) onFinished(done);
  };

  const stop = () =>
    Alert.alert(t.stopAsk, undefined, [
      { text: t.cancel, style: 'cancel' },
      { text: t.stop, onPress: () => void end().catch(failed) },
    ]);

  const navMode = (navMode: NavMode) => {
    onPrefs({ ...prefs, navMode });
    restartGps().catch(failed);
  };

  const planning = mode === 'plan' && !hike;
  const zoomBy = (by: number) => camera.current?.zoomTo(zoom.current + by, { duration: 250 });
  const zoomButtons = { in: () => zoomBy(1), out: () => zoomBy(-1) };
  const today = dayKey(new Date());
  const checks = waterChecks();
  const checked = (plan.places ?? []).filter((p) => {
    const seen = recentCheck(p, checks, today, prefs.springTrustDays);
    return seen !== null && seen.state !== 'dry';
  }).map((p) => p.point);
  const map = mapStyle ? (
    <MapCanvas
      key={built ?? 'online'}
      mapStyle={mapStyle}
      camera={camera}
      line={line}
      segments={hike ? undefined : plan.trek.segments}
      off={hike ? undefined : plan.trek.off}
      grade={planning && grade ? plan.profile : null}
      waypoints={planning && !plan.trek.imported ? plan.trek.points : undefined}
      onDragPoint={planning ? (i, to) => void plan.move(i, to) : undefined}
      handles={planning && !plan.trek.imported ? plan.trek.segments.map((seg) => pointOn(seg, lineLength(seg) / 2)) : undefined}
      onDragHandle={(i, to) => void plan.bend(i, to)}
      caches={hike ? hike.route.caches : plan.trek.caches}
      checked={layers.water ? checked : undefined}
      pins={hike ? undefined : plan.trek.pins}
      back={back}
      scaleBottom={hike ? 12 : undefined}
      marker={scrub !== null && line.length > 1 ? pointOn(line, scrub) : place?.point ?? null}
      me={me}
      fps={balanced ? BALANCED_FPS : undefined}
      onPress={press}
      onZoom={(z) => { zoom.current = z; }}
      onUserMove={() => setFollow('off')}
      onReady={() => {
        if (walking) zoomNext.current = true;
        setLoads((n) => n + 1);
      }}
      onFail={() => setMessage(t.error)}
    />
  ) : (
    <View style={{ flex: 1, justifyContent: 'center', padding: 32 }}><Text style={s.heading}>{t.mapMissing}</Text></View>
  );

  if (hike) {
    const controls = (
      <MapControls zoomIn={zoomButtons.in} zoomOut={zoomButtons.out} labels={{ in: t.zoomIn, out: t.zoomOut }}>
        <RoundButton icon={follow === 'off' ? 'locate' : follow === 'centre' ? 'heading' : 'north'} on={follow !== 'off'}
          label={follow === 'off' ? t.position : follow === 'centre' ? t.turnWithMe : t.northUp} onPress={locate} />
        <RoundButton icon="layers" label={t.mapLayers} on={layering} onPress={() => setLayering(!layering)} />
        {layering && (Object.keys(t.layerNames) as (keyof Layers)[]).map((key) => (
          <Chip key={key} label={t.layerNames[key]} on={layers[key]} onPress={() => setLayers({ ...layers, [key]: !layers[key] })} />
        ))}
      </MapControls>
    );
    return (
      <View style={{ flex: 1, backgroundColor: COLOURS.paper }}>
        <Walking hike={hike} map={map} prefs={prefs} onPrefs={onPrefs} plan={plan} message={message} controls={controls}
          back={back} onScrub={setScrub} onNavMode={navMode} onSos={onSos} onStop={stop}
          onRouteBack={() => {
            setFollow('off');
            if (back) fit(back.line);
          }} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLOURS.paper }}>
      <View style={{ flex: 1 }}>
        {map}
        <View pointerEvents="box-none" style={styles.actions}>
          {mode === 'home' && !place && <SosButton onPress={onSos} />}
          {!(planning && sheetFull) && <MapControls zoomIn={zoomButtons.in} zoomOut={zoomButtons.out} labels={{ in: t.zoomIn, out: t.zoomOut }}>
            {mode === 'home' && (
              <RoundButton icon={follow === 'off' ? 'locate' : follow === 'centre' ? 'heading' : 'north'} on={follow !== 'off'}
                label={follow === 'off' ? t.position : follow === 'centre' ? t.turnWithMe : t.northUp} onPress={locate} />
            )}
          </MapControls>}
          {/* A row, so the button's flexGrow acts on its width and not its height. */}
          {mode === 'home' && !place && <View style={{ flexDirection: 'row' }}><Button label={t.plan} kind="main" onPress={() => onMode('plan')} /></View>}
        </View>
      </View>
      {mode === 'home' && (
        <MapHome places={plan.places ?? []} index={index} layers={layers} onLayers={setLayers} onHit={hit}
          status={installedPack() ? t.dataPack : mapStyle ? t.dataLocal : t.dataNone} />
      )}
      {planning && (
        <>
          {!sheetFull && <PlanHeader plan={plan} prefs={prefs} onPrefs={onPrefs} index={index} snap={snap} onSnap={setSnap}
            insert={insert} onInsert={setInsert}
            onFound={(point) => camera.current?.easeTo({ center: point, zoom: FOLLOW_ZOOM - 2, duration: 600 })} />}
          <PlanSheet onFull={setSheetFull}>
            {message && <Notice tone="danger">{message}</Notice>}
            <PlanPanel plan={plan} prefs={prefs} snap={snap} tool={tool} onTool={setTool} grade={grade} onGrade={setGrade}
              onScrub={setScrub} onBrief={() => onMode('brief')} onClose={() => { setTool(null); onMode('home'); }} />
          </PlanSheet>
        </>
      )}
      {(mode === 'home' && (message || place)) && (
        <View style={[styles.sheet, { paddingBottom: 12 }]}>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ gap: 12 }}>
            {message && <Notice tone="danger">{message}</Notice>}
            {mode === 'home' && place && (
              <PlaceCard place={place} me={me} prefs={prefs} onStart={startHere} onClose={() => setPlace(null)} />
            )}
          </ScrollView>
        </View>
      )}
      {mode === 'brief' && (
        <TrekBrief plan={plan} prefs={prefs} packUrl={packUrl} labels={labels} starting={busy}
          onEdit={() => onMode('plan')} onStart={start}
          onAddCache={() => {
            setTool('cache');
            onMode('plan');
          }} onClose={() => onMode('home')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // One column down the far edge: SOS, zoom, position, plan.
  actions: { position: 'absolute', bottom: 12, end: 12, alignItems: 'flex-end', gap: 8 },
  sheet: {
    backgroundColor: C.sheet, paddingHorizontal: 16, paddingTop: 16, maxHeight: '55%',
    borderTopLeftRadius: 20, borderTopRightRadius: 20, ...SHADOW,
  },
});
