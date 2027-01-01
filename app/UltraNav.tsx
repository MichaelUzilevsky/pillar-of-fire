import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import device from '../modules/device';
import { ultra as U } from '../src/core/palette';
import { batteryRate } from '../src/core/summary';
import { mute, setPaused } from '../src/data/session';
import { ltr, t } from '../src/i18n';
import { time } from '../src/i18n/format';
import { F } from './fonts';
import { SosButton } from './MapHome';
import { PeekMap } from './PeekMap';
import { RADIUS } from './theme';
import { useHold } from './ui';
import type { Facts, Hike } from './useHikeFacts';
import type { WayBack } from './useWayBack';

const PEEK_MS = 10_000;
const SLIDE_PX = 200;

/** `words` marks a sentence rather than a figure, which is set smaller. */
const Card = ({ title, value, alert, words }: { title: string; value: string; alert?: boolean | 'danger'; words?: boolean }) => (
  <View style={{ backgroundColor: U.card, borderWidth: 1, borderColor: alert === 'danger' ? U.danger : alert ? U.accent : U.line, borderRadius: RADIUS.card, padding: 14, gap: 4 }}>
    <Text style={{ fontFamily: F.body, color: U.soft, fontSize: 15, textAlign: 'auto' }}>{title}</Text>
    <Text style={{ fontFamily: F.display, color: alert === 'danger' ? U.danger : alert ? U.accent : U.ink, fontSize: words ? 18 : 30, fontVariant: ['tabular-nums'], textAlign: 'auto' }}>{value}</Text>
  </View>
);

/** `hold` is the label once held long enough; the button then has to be held. */
function Outline({ label, onPress, hold }: { label: string; onPress: () => void; hold?: string }) {
  const held = useHold(hold ? onPress : undefined);
  return (
    <Pressable accessibilityRole="button" onPress={hold ? undefined : onPress} {...held.props}
      style={({ pressed }) => ({
        minHeight: 56, borderWidth: 1, borderColor: U.soft, borderRadius: RADIUS.card,
        alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? U.beigePressed : U.sheet,
      })}>
      <Text style={{ fontFamily: F.semi, color: U.ink, fontSize: 17 }}>{held.armed ? hold : label}</Text>
    </Pressable>
  );
}

/** A blank screen for the pocket. Only a deliberate slide gets out, so a thigh can't. */
function PocketLock({ onUnlock }: { onUnlock: () => void }) {
  const [dragged, setDragged] = useState(0);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => setDragged(Math.min(SLIDE_PX, Math.abs(g.dx))),
    onPanResponderRelease: (_, g) => {
      setDragged(0);
      if (Math.abs(g.dx) >= SLIDE_PX) onUnlock();
    },
  })).current;
  return (
    <Modal animationType="fade" onRequestClose={onUnlock}>
      <View style={{ flex: 1, backgroundColor: U.sheet, justifyContent: 'flex-end', padding: 32, paddingBottom: 80 }}>
        <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={t.slideUnlock}
          accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={onUnlock}
          style={{ height: 64, borderRadius: 32, borderWidth: 1, borderColor: '#333333', justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ fontFamily: F.body, color: '#555555', fontSize: 16 }}>{t.slideUnlock}</Text>
          <View style={{ position: 'absolute', height: 8, width: dragged, backgroundColor: U.accent, bottom: 6, borderRadius: 4 }} />
        </View>
      </View>
    </Modal>
  );
}

/** Black screen with four cards. Peeking draws the route by itself: the real map costs too much. */
export function UltraNav({ hike, facts, back, onSos, onNormal, onStop }: {
  hike: Hike; facts: Facts; back: WayBack | null; onSos: () => void; onNormal: () => void; onStop: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [peeking, setPeeking] = useState(false);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    if (!peeking) return;
    const timer = setTimeout(() => setPeeking(false), PEEK_MS);
    return () => clearTimeout(timer);
  }, [peeking]);
  const level = device?.battery() ?? null;
  const { started, battery: startLevel } = hike.session;
  const rate = batteryRate(startLevel ?? null, level, started ? (Date.now() - started) / 60_000 : 0);
  const { offMetres, accuracy } = facts;
  return (
    <View style={{ flex: 1, backgroundColor: U.sheet }}>
      <StatusBar style="light" />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: insets.top + 8, paddingHorizontal: 16 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: F.body, color: U.ink, fontSize: 15, fontVariant: ['tabular-nums'], textAlign: 'auto' }}>
            {[level === null ? null : t.battery(Math.round(level * 100)), accuracy === null ? t.waitingGps : ltr(t.gps(accuracy))]
              .filter(Boolean).join(' · ')}
          </Text>
          <Text style={{ fontFamily: F.body, color: U.soft, fontSize: 13, textAlign: 'auto' }}>
            {rate === null ? t.rateUnknown : t.batteryRate(ltr(rate.toFixed(1)))}
          </Text>
        </View>
        <SosButton onPress={onSos} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 16 }}>
        {facts.paused && (
          <>
            <Card title={t.pausedTitle} value={t.pausedBody} alert words />
            <Outline label={t.resumeHike} onPress={() => setPaused(false)} />
          </>
        )}
        {offMetres !== null && <Card title={t.offRoute} value={t.offRouteBanner(t.km(offMetres))} alert />}
        {offMetres !== null && (
          <>
            <Outline label={t.routeBack} onPress={() => setPeeking(true)} />
            <Outline label={t.muteFive} onPress={mute} />
          </>
        )}
        {!facts.zonesChecked && <Text style={{ color: U.warn, textAlign: 'auto' }}>{t.noZoneCheck}</Text>}
        {facts.weak && <Text style={{ color: U.warn, textAlign: 'auto' }}>{t.gpsWeak}</Text>}
        {peeking ? <PeekMap line={hike.route.line} here={hike.last?.point ?? null} back={offMetres === null ? null : back} /> : (
          <>
            <Card title={t.nextPoint} value={facts.headline} />
            <Card title={t.remainingKm} value={`${t.km(facts.toGo)}${facts.left ? ` · ↑${t.metres(facts.left.climb)}` : ''}`} />
            <Card title={`${t.eta} / ${t.sunset}`} alert={facts.arrivalState === 'dark' ? 'danger' : facts.late}
              value={ltr(`${facts.arrival ? time(facts.arrival) : '—'} / ${facts.sunset ? time(facts.sunset) : '—'}`)} />
            <Card title={t.nextWater} value={`${facts.waterText}${facts.water && !facts.sure ? ` (${t.unverified})` : ''}`} />
          </>
        )}
        <Outline label={t.peek} onPress={() => setPeeking(true)} />
        <Outline label={t.pocket} onPress={() => setLocked(true)} />
        <View style={{ height: 24 }} />
        <Outline label={t.toNormal} onPress={onNormal} />
        <View style={{ height: 24 }} />
        {/* Finish only once paused, as on the map screen. Keyed so a held state can't carry over. */}
        {facts.paused
          ? <Outline key="finish" label={t.finishSave} onPress={onStop} />
          : <Outline key="pause" label={t.pauseHold} hold={t.releasePause} onPress={() => setPaused(true)} />}
      </ScrollView>
      {locked && <PocketLock onUnlock={() => setLocked(false)} />}
    </View>
  );
}
