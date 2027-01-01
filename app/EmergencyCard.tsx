import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Linking, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import device from '../modules/device';
import { emergencyText, type Position } from '../src/core/emergency';
import { formatItm, formatLatLng } from '../src/core/grid';
import { redNight } from '../src/core/palette';
import { current } from '../src/data/session';
import { ltr, t } from '../src/i18n';
import { dateTime } from '../src/i18n/format';
import { Directory } from './Contacts';
import { F } from './fonts';
import { Button, Notice, s } from './ui';
import { C, RADIUS } from './theme';

const toPosition = ({ coords, timestamp }: Location.LocationObject): Position => ({
  point: [coords.longitude, coords.latitude], accuracy: coords.accuracy ?? 999, time: timestamp,
});
const OPEN_SKY_M = 25;

/** Your position, large enough to read out, with one tap to text it or call for help. */
export function EmergencyCard({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [night, setNight] = useState(false);
  const [copied, setCopied] = useState(false);
  const [at, setAt] = useState<Position | null>(() => {
    const last = current()?.last;
    return last ? { point: last.point, accuracy: last.accuracy, time: last.time } : null;
  });
  const [error, setError] = useState<string | null>(null);
  const failed = (e: unknown) => setError(`${t.error}: ${String(e)}`);

  useEffect(() => {
    let closed = false;
    let watch: Location.LocationSubscription | null = null;
    const show = (next: Location.LocationObject | null) => {
      if (!closed && next) setAt((old) => (old && old.time > next.timestamp ? old : toPosition(next)));
    };
    (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return setError(t.locationDenied);
      // An old position at once is better than none while a new one is found.
      show(await Location.getLastKnownPositionAsync());
      const next = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 1 }, show);
      if (closed) next.remove();
      else watch = next;
    })().catch((e) => !closed && failed(e));
    return () => {
      closed = true;
      watch?.remove();
    };
  }, []);

  // The age on screen keeps counting while the card is open.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const level = device?.battery() ?? null;
  const battery = level === null ? null : Math.round(level * 100);
  const message = at && [
    emergencyText(at, {
      help: t.emergencyHelp, coords: t.coords, grid: t.grid, accuracy: t.accuracyIs,
      taken: (ms) => t.takenAt(dateTime(ms)),
    }),
    ...(battery === null ? [] : [t.batteryLine(battery)]),
  ].join('\n');
  const text = () => {
    const joiner = Platform.OS === 'ios' ? '&' : '?';
    Linking.openURL(`sms:${joiner}body=${encodeURIComponent(message!)}`).catch(failed);
  };

  // Red on black keeps your night vision, so at night nothing on the card uses another colour.
  const ink = night ? redNight.ink : C.ink;
  const ground = night ? redNight.ground : C.sheet;
  const kind = night ? 'night' : 'plain';
  const warning = (words: string, tone: 'warn' | 'danger') => (night
    ? <Text style={[s.body, { color: ink }]}>{words}</Text>
    : <Notice tone={tone}>{words}</Notice>);
  const rough = !!at && at.accuracy > OPEN_SKY_M;
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      {night && <StatusBar style="light" />}
      <ScrollView style={{ flex: 1, backgroundColor: ground }}
        contentContainerStyle={{ padding: 20, gap: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
        <View style={s.row}>
          <Button label={t.close} kind={kind} onPress={onClose} />
          <Button label={t.night} kind={kind} onPress={() => setNight(!night)} />
        </View>
        <Text style={[s.title, { color: ink }]} accessibilityRole="header">{t.emergency}</Text>
        {error && warning(error, 'danger')}
        <View style={{ gap: 8, padding: 16, borderRadius: RADIUS.card, borderWidth: 1,
          borderColor: night ? ink : C.line, backgroundColor: night ? ground : C.card }}>
          {at ? (
            <>
              <Text style={[s.caption, { color: ink }]}>{t.giantItm}</Text>
              <Text selectable adjustsFontSizeToFit numberOfLines={1}
                style={[s.numbers, { fontFamily: F.display, fontSize: 40, color: ink, textAlign: 'left', writingDirection: 'ltr' }]}>
                {ltr(formatItm(at.point))}
              </Text>
              <Text selectable style={[s.heading, s.numbers, { color: ink }]}>{`${t.wgs}: ${ltr(formatLatLng(at.point))}`}</Text>
              <Text style={[s.body, s.numbers, { color: night ? ink : rough ? C.warnInk : C.ink }]}>
                {`${t.accuracyIs(Math.round(at.accuracy))} · ${t.fixAge(Math.max(0, Math.round((now - at.time) / 60_000)))} · ${dateTime(at.time)}`}
              </Text>
              {rough && warning(t.openSky, 'warn')}
              <View style={s.row}>
                <Button label={copied ? t.copied : t.copy} kind={kind} onPress={() => {
                  device?.copy(`${t.grid} ${formatItm(at.point)} · ${formatLatLng(at.point)}`).then(() => setCopied(true), failed);
                }} />
                <Button label={t.sms} kind={night ? 'night' : 'main'} onPress={text} />
              </View>
            </>
          ) : <Text style={[s.body, { color: ink }]}>{t.waitingGps}</Text>}
        </View>
        <Directory body={message ?? undefined} coordination={false} night={night} />
      </ScrollView>
    </Modal>
  );
}
