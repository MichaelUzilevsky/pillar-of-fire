import { useMemo, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import device from '../modules/device';
import type { Labels } from '../map-style/style';
import { DEFAULT_LAYERS } from '../map-style/style';
import { daylight } from '../src/core/daylight';
import { endsAfter } from '../src/core/expiry';
import { climbStats } from '../src/core/elevation';
import { cumulative, pointAt } from '../src/core/geo';
import { isReliable, isWater } from '../src/core/places';
import type { Prefs } from '../src/core/prefs';
import { sliceProfile } from '../src/core/stages';
import { trekToGpx } from '../src/core/trek';
import { walkingMinutes } from '../src/core/walktime';
import { cacheStops, dryBetween, litresFor, waterMarks } from '../src/core/water';
import { addDays, dayKey } from '../src/core/weather';
import { installedPack } from '../src/data/pack';
import { REACH_M } from '../src/data/session';
import { savedTreks, saveTrek, shareBundle, shareGpx, waterChecks } from '../src/data/treks';
import { t } from '../src/i18n';
import { date, dayName, placeName, time } from '../src/i18n/format';
import { Coordination, ParksLine } from './Contacts';
import { EmergencyCard } from './EmergencyCard';
import { SosButton } from './MapHome';
import { Hazards } from './Hazards';
import { bounds, MapCanvas, useMapStyle } from './MapCanvas';
import { isVerified, verifyOffline } from './offlineReady';
import { PlaceRows } from './PlaceRows';
import { DifficultyBadge } from './RouteDetails';
import { Button, Field, Notice, s, Section, Stat, Stepper } from './ui';
import { C } from './theme';
import type { PlanState } from './usePlan';
import { WaterBar } from './WaterBar';
import { WeatherSection } from './WeatherSection';
import { useWeather } from './weatherData';

/** The route on a large still map, with mapped firing zones hatched. */
function MapHeader({ plan, packUrl, labels }: { plan: PlanState; packUrl: string; labels: Labels }) {
  const insets = useSafeAreaInsets();
  const style = useMapStyle(packUrl, installedPack()?.built, labels, DEFAULT_LAYERS);
  const camera = useMemo(() => ({ current: null as null | import('@maplibre/maplibre-react-native').CameraRef }), []);
  const top = insets.top + 64; // below the Close and SOS buttons
  return (
    <View style={{ height: top + 240, backgroundColor: C.sand }} pointerEvents="none">
      {style && plan.line.length > 1 && (
        <MapCanvas mapStyle={style} scaleTop={top} line={plan.line} segments={plan.trek.segments} off={plan.trek.off}
          camera={(ref) => {
            camera.current = ref;
            ref?.fitBounds(bounds(plan.line), { padding: { top: top + 20, bottom: 24, left: 24, right: 24 }, duration: 0 });
          }} />
      )}
    </View>
  );
}

function OfflineCard({ plan }: { plan: PlanState }) {
  const [passed, setPassed] = useState(() => (isVerified(plan.trek, plan.line) ? 4 : 0));
  const [state, setState] = useState<'idle' | 'running' | 'failed'>('idle');
  const run = async () => {
    setState('running');
    setPassed(0);
    const result = await verifyOffline(plan.trek, plan.line, plan.outside, setPassed);
    setState(result === 4 ? 'idle' : 'failed');
  };
  return (
    <Section title={t.offlineCard}>
      {t.steps.map((name, i) => (
        <Text key={name} style={[s.body, state === 'failed' && i === passed && { color: C.danger }]}>
          {`${i < passed ? '✓' : state === 'failed' && i === passed ? '✗' : '○'}  ${name}`}
        </Text>
      ))}
      {passed === 4 ? <Notice tone="ok">{t.verified}</Notice>
        : <Button label={t.makeAvailable} kind="main" busy={state === 'running'} onPress={run} />}
    </Section>
  );
}

/** Everything to look at before leaving: offline readiness, safety, water and daylight by day. */
export function TrekBrief({ plan, prefs, packUrl, labels, starting, onEdit, onAddCache, onStart, onClose }: {
  plan: PlanState; prefs: Prefs; packUrl: string; labels: Labels; starting: boolean;
  onEdit: () => void; onAddCache: () => void; onStart: () => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { trek, setTrek, line, profile, crossings, outside, found, days } = plan;
  const [saved, setSaved] = useState(() => savedTreks().some((x) => x.id === trek.id));
  const [error, setError] = useState<string | null>(null);
  const [sos, setSos] = useState(false);
  const [sharing, setSharing] = useState(false);
  const expiry = device?.installExpiry() ?? null;
  const cum = useMemo(() => cumulative(line), [line]);
  const total = cum[cum.length - 1] ?? 0;

  const today = dayKey(new Date());
  // A trek whose last day has passed counts as undated, so nothing is judged against old dates.
  const start = trek.startDate && addDays(trek.startDate, Math.max(1, days.length) - 1) >= today ? trek.startDate : null;
  // Weather needs a date, so an undated trek is shown as if it started today.
  const dated = useMemo(
    () => (days.length ? days.map((d) => d.to) : [total]).map((to, i, ends) => ({
      date: addDays(start ?? today, i),
      point: pointAt(line, cum, ((i ? ends[i - 1] : 0) + to) / 2),
    })),
    [days, start, today, line, cum]);
  const weather = useWeather(trek.id, dated);

  const checks = waterChecks();
  const walkDay = start && start > today ? start : today;
  const sure = (p: NonNullable<typeof found>[number]) => isReliable(p, checks, walkDay, prefs.springTrustDays);
  const caches = cacheStops(line, trek.caches ?? [], REACH_M);
  const sourcesOn = (day: string) => [
    ...(found ?? []).filter((p) => isReliable(p, checks, day, prefs.springTrustDays)).map((p) => p.along), ...caches,
  ];
  const marks = [...waterMarks(found ?? [], sure, isWater), ...caches.map((along) => ({ along, sure: true }))];
  // Worked out once, so the water card and the day cards can't disagree.
  const dryDays = days.map((day, i) => dryBetween(sourcesOn(dated[i].date > today ? dated[i].date : today), day.from, day.to));
  const driest = dryDays.reduce((worst, dry, i) => (dry.to - dry.from > worst.metres ? { day: i, metres: dry.to - dry.from } : worst),
    { day: 0, metres: 0 });
  const stats = useMemo(() => (profile ? climbStats(profile) : null), [profile]);
  const built = installedPack()?.built;

  const step = (by: number) => {
    const next = start ? addDays(start, by) : by > 0 ? today : null;
    // A trek already under way may move back to today but no earlier.
    setTrek((old) => ({ ...old, startDate: next && next >= today ? next : null }));
  };
  const share = (run: Promise<void>) => run.catch((e) => setError(`${t.error}: ${String(e)}`));
  const name = trek.name || t.untitled;

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.sheet }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View>
            <MapHeader plan={plan} packUrl={packUrl} labels={labels} />
            <View style={{ position: 'absolute', top: insets.top + 8, start: 16, end: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row' }}><Button compact label={t.close} onPress={onClose} /></View>
              <SosButton onPress={() => setSos(true)} />
            </View>
          </View>
          <View style={{ padding: 20, gap: 24 }}>
          <View style={{ gap: 8 }}>
            <Field label={t.trekName} value={trek.name} onChangeText={(next) => setTrek((old) => ({ ...old, name: next }))} />
            <View style={s.row}>
              <Stat label={t.distance} value={t.km(total)} />
              {stats && <Stat label={t.climb} value={`↑${t.metres(stats.climb)}`} />}
              {stats && <Stat label={t.descent} value={`↓${t.metres(stats.descent)}`} />}
              {profile && <Stat label={t.walking} value={t.duration(walkingMinutes(profile, prefs.walker))} />}
            </View>
            <DifficultyBadge analysis={plan.analysis} />
            <View style={s.row}>
              <Button label={t.editRoute} onPress={onEdit} />
              <Button label={saved ? t.saved : t.save} disabled={saved} onPress={() => {
                saveTrek(trek);
                setSaved(true);
              }} />
              <Button label={t.shareTrek} kind={sharing ? 'main' : 'plain'} onPress={() => setSharing(!sharing)} />
            </View>
            {sharing && (
              <View style={s.row}>
                <Button label={t.shareZip} onPress={() => share(shareBundle(name, [{ ...trek, name }]))} />
                <Button label={t.shareGpxFile} onPress={() => share(shareGpx(name, trekToGpx({ ...trek, name })))} />
              </View>
            )}
            {error && <Notice tone="danger">{error}</Notice>}
            <Stepper label={t.startDate} value={start ? dayName(start) : t.noDate} onLess={() => step(-1)} onMore={() => step(1)} />
          </View>

          <OfflineCard plan={plan} />
          {expiry !== null && endsAfter(expiry, start ?? today, days.length || 1) && (
            <Notice tone="warn">{t.expiryBlock(date(new Date(expiry)))}</Notice>
          )}

          <Section title={t.safety}>
            <Hazards crossings={crossings} outside={outside} />
            {crossings && built && <Text style={s.caption}>{t.areasFrom(date(new Date(built)))}</Text>}
            <Coordination />
            <ParksLine />
          </Section>
          <WeatherSection weather={weather} days={dated} />

          <Section title={t.waterBar}>
            {found ? (
              <>
                <WaterBar total={total} marks={marks} />
                {days.length > 0 && <Text style={s.buttonText}>{t.driest(driest.day + 1, t.km(driest.metres))}</Text>}
                <Text style={s.caption}>{`${t.waterBarKey}\n${t.waterRuleNow(prefs.springTrustDays)}`}</Text>
              </>
            ) : <Notice tone="warn">{t.noPlaces}</Notice>}
            <Button label={t.addCache} onPress={onAddCache} />
          </Section>

          <Section title={t.days}>
            {!days.length && <Notice tone="warn">{profile === undefined ? t.working : t.noHeights}</Notice>}
            {days.map((day, i) => {
              const on = dated[i].date;
              const sun = daylight(new Date(`${on}T12:00:00`), pointAt(line, cum, day.to));
              const light = (sun.sunset.getTime() - sun.sunrise.getTime()) / 60_000;
              const spare = light - day.minutes - prefs.sunsetBufferMin;
              const latest = new Date(sun.sunset.getTime() - (day.minutes + prefs.sunsetBufferMin) * 60_000);
              const dry = dryDays[i];
              const dryMinutes = profile ? walkingMinutes(sliceProfile(profile, dry.from, dry.to), prefs.walker) : 0;
              const last = i === days.length - 1;
              return (
                <View key={day.to} style={[{ gap: 4 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.hairline, paddingTop: 8 }]}>
                  <Text style={s.heading}>{start ? `${t.dayN(i + 1)} · ${dayName(on)}` : t.dayN(i + 1)}</Text>
                  <Text style={[s.body, s.numbers]}>
                    {t.dayTotals(t.km(day.metres), t.metres(day.climb), t.metres(day.descent), t.duration(day.minutes))}
                  </Text>
                  <Text style={s.caption}>{`${t.sun(time(sun.sunrise), time(sun.sunset))} · ${t.estimate}`}</Text>
                  {spare >= 0
                    ? <Text style={s.body}>{`${t.latestStart(time(latest))} · ${t.buffer(t.duration(light - day.minutes))}`}</Text>
                    : <Notice tone="warn">{day.minutes > light ? t.noBuffer : t.latestStart(time(latest))}</Notice>}
                  {found && <Text style={s.body}>{t.dayWater(t.km(dry.to - dry.from), String(litresFor(dryMinutes, prefs.litresPerHour)))}</Text>}
                  {!last && <Text style={s.body}>{day.camp ? t.nightAt(placeName(day.camp) || t.kinds.camp_site) : t.noCamp}</Text>}
                  {day.metres > prefs.dayKm * 1000 + 100 && <Notice tone="warn">{`${t.dayKm}: ${t.km(prefs.dayKm * 1000)}`}</Notice>}
                  {day.climb > prefs.dayClimb + 20 && <Notice tone="warn">{`${t.dayClimb}: ${t.metres(prefs.dayClimb)}`}</Notice>}
                  {!last && trek.stops.includes(day.to) && (
                    <View style={s.row}>
                      <Button label={t.dontSleep} onPress={() => setTrek((old) => ({ ...old, stops: old.stops.filter((x) => x !== day.to) }))} />
                    </View>
                  )}
                </View>
              );
            })}
            {trek.stops.length > 0 && <Button label={t.autoDays} onPress={() => setTrek((old) => ({ ...old, stops: [] }))} />}
          </Section>

          {found && (
            <PlaceRows found={found} prefs={prefs} day={walkDay}
              onSleep={(along) => setTrek((old) => ({ ...old, stops: [...old.stops, along].sort((a, b) => a - b) }))} />
          )}
          </View>
        </ScrollView>
        {/* Keeps the clock readable over the map and over text scrolled beneath it. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, start: 0, end: 0, height: insets.top, backgroundColor: C.sheet, opacity: 0.9 }} />
        <View style={{ padding: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: C.line, flexDirection: 'row' }}>
          <Button label={t.startNav} kind="main" busy={starting} disabled={profile === undefined} onPress={onStart} />
        </View>
      </View>
      {sos && <EmergencyCard onClose={() => setSos(false)} />}
    </Modal>
  );
}
