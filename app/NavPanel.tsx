import { useKeepAwake } from 'expo-keep-awake';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { setPaused } from '../src/data/session';
import type { Found } from '../src/core/places';
import type { NavMode, Prefs } from '../src/core/prefs';
import { t } from '../src/i18n';
import { coords, placeName, time } from '../src/i18n/format';
import { LogWater } from './PlaceCard';
import { ProfileChart } from './ProfileChart';
import { C } from './theme';
import { Button, Choice, Notice, s, Stat } from './ui';
import type { Facts, Hike } from './useHikeFacts';

const KeepAwake = () => {
  useKeepAwake();
  return null;
};

const ARRIVAL_COLOURS = { ok: C.action, tight: C.warn, dark: C.danger };
const keys = <T extends string>(names: Record<T, string>) => Object.entries(names) as [T, string][];

/** The drawer while walking: figures and Pause at a glance, everything else a swipe up. */
export function NavPanel({ hike, facts, prefs, onVoice, onNavMode, onScrub, onStop }: {
  hike: Hike; facts: Facts; prefs: Prefs;
  onVoice: (voice: Prefs['voice']) => void; onNavMode: (mode: NavMode) => void;
  onScrub: (d: number | null) => void; onStop: () => void;
}) {
  // Held from the moment you open it, so walking on can't change which source you are logging.
  const [logging, setLogging] = useState<Found | null>(null);
  const [, redraw] = useState(0);
  const { water, logTarget, arrivalState: arrival, paused } = facts;
  return (
    <>
      {prefs.navMode === 'normal' && !paused && <KeepAwake />}
      <View style={s.row}>
        <Stat label={t.remainingKm} value={t.km(facts.toGo)} />
        {facts.left && <Stat label={t.climbLeft} value={t.metres(facts.left.climb)} />}
        {facts.arrival && <Stat label={t.eta} value={time(facts.arrival)} colour={arrival ? ARRIVAL_COLOURS[arrival] : undefined} />}
        {facts.sunset && <Stat label={t.sunset} value={time(facts.sunset)} />}
      </View>
      {!hike.route.profile && <Notice tone="warn">{t.noArrival}</Notice>}
      {/* Finish is only offered once paused, so one stray touch can't end a hike. The buttons are keyed
          apart so the held button's state can't carry over. */}
      <View style={s.row}>
        {paused ? (
          <>
            <Button key="resume" label={t.resumeHike} kind="main" onPress={() => setPaused(false)} />
            <Button label={t.finishSave} kind="danger" onPress={onStop} />
          </>
        ) : <Button key="pause" label={t.pauseHold} hold={t.releasePause} onPress={() => setPaused(true)} />}
      </View>
      <Text style={s.body}>{`${t.nextPoint}: ${facts.headline}`}</Text>
      {facts.found ? (
        <>
          <Button label={`${t.nextWater}: ${facts.waterText}${water && !facts.sure ? ` (${t.unverified})` : ''}`}
            disabled={!logTarget} onPress={() => setLogging(logging ? null : logTarget)} />
          {logging && (
            <>
              <Text style={s.body}>{`${placeName(logging) || t.kinds[logging.class]} · ${t.atKm(t.km(logging.along))}`}</Text>
              <LogWater place={logging} onLogged={() => { setLogging(null); redraw((n) => n + 1); }} />
            </>
          )}
        </>
      ) : <Notice tone="warn">{t.noPlaces}</Notice>}
      {hike.route.profile && <ProfileChart profile={hike.route.profile} at={facts.along} onScrub={onScrub} />}
      <Choice label={t.voice} value={prefs.voice} options={keys(t.voices)} onChange={onVoice} />
      <Choice label={t.power} value={prefs.navMode} options={keys(t.modes)} onChange={onNavMode} />
      <Text selectable style={[s.caption, s.numbers]}>{hike.last ? coords(hike.last.point, prefs.coords) : t.waitingGps}</Text>
    </>
  );
}
