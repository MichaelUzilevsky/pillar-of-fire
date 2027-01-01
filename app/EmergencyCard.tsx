import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Linking, Platform, Share, Text, View } from 'react-native';
import { emergencyText, type Position } from '../src/core/emergency';
import { formatItm, formatLatLng } from '../src/core/grid';
import { current } from '../src/data/session';
import { t } from '../src/i18n';
import { dateTime } from '../src/i18n/format';
import { Button, Notice, s, Screen, Section } from './ui';

const NUMBERS = [['police', '100'], ['ambulance', '101'], ['fire', '102']] as const;

const toPosition = ({ coords, timestamp }: Location.LocationObject): Position => ({
  point: [coords.longitude, coords.latitude], accuracy: coords.accuracy ?? 999, time: timestamp,
});

/** Your position, large enough to read out, with one tap to text it or call for help. */
export function EmergencyCard({ onClose }: { onClose: () => void }) {
  const [at, setAt] = useState<Position | null>(() => {
    const last = current()?.last;
    return last ? { point: last.point, accuracy: last.accuracy, time: last.time } : null;
  });
  const [error, setError] = useState<string | null>(null);
  const failed = (e: unknown) => setError(`${t.error}: ${String(e)}`);

  useEffect(() => {
    let closed = false;
    const show = (next: Location.LocationObject | null) => {
      if (!closed && next) setAt((old) => (old && old.time > next.timestamp ? old : toPosition(next)));
    };
    (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return setError(t.locationDenied);
      // An old position at once is better than none while a new one is found.
      show(await Location.getLastKnownPositionAsync());
      show(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
    })().catch((e) => !closed && failed(e));
    return () => {
      closed = true;
    };
  }, []);

  // The age on screen keeps counting while the card is open.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const message = at && emergencyText(at, {
    help: t.emergencyHelp, coords: t.coords, grid: t.grid, accuracy: t.accuracyIs,
    taken: (ms) => t.takenAt(dateTime(ms)),
  });
  const text = () => {
    const joiner = Platform.OS === 'ios' ? '&' : '?';
    Linking.openURL(`sms:${joiner}body=${encodeURIComponent(message!)}`).catch(failed);
  };

  return (
    <Screen title={t.emergency} onClose={onClose}>
      {error && <Notice danger>{error}</Notice>}
      {at ? (
        <View style={{ gap: 12 }}>
          <Section title={t.coords}><Text selectable style={s.title}>{formatLatLng(at.point)}</Text></Section>
          <Section title={t.grid}><Text selectable style={s.title}>{formatItm(at.point)}</Text></Section>
          <Text style={s.body}>
            {`${t.accuracyIs(Math.round(at.accuracy))}. ${t.fixAge(Math.max(0, Math.round((now - at.time) / 60_000)))}`}
          </Text>
          <View style={s.row}>
            <Button label={t.sendText} kind="main" onPress={text} />
            <Button label={t.shareText} onPress={() => Share.share({ message: message! }).catch(failed)} />
          </View>
        </View>
      ) : <Text style={s.body}>{t.waitingGps}</Text>}
      <View style={{ gap: 8 }}>
        {NUMBERS.map(([who, number]) => (
          <Button key={number} kind="danger" label={t.call(t[who], number)}
            onPress={() => Linking.openURL(`tel:${number}`).catch(failed)} />
        ))}
      </View>
    </Screen>
  );
}
