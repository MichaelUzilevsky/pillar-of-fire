import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import device from '../modules/device';
import type { Prefs } from '../src/core/prefs';
import { cleanAddress, type Manifest } from '../src/data/pack';
import { ltr, t } from '../src/i18n';
import { PackCard } from './PackCard';
import { DisplayChoices, HikerChoices, testVoice, type Change } from './SettingsScreen';
import { C } from './theme';
import { Button, Notice, Page, s, Section } from './ui';

function usePackSize(url: string): number | null {
  const [mb, setMb] = useState<number | null>(null);
  useEffect(() => {
    const base = cleanAddress(url);
    if (!base) return;
    fetch(`${base}/manifest.json`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((m: Manifest) => setMb(Math.round(m.files.reduce((n, f) => n + f.size, 0) / 1e6)))
      .catch((e) => console.warn('pack size', e));
  }, [url]);
  return mb;
}

function Permission({ label, ask }: { label: string; ask: () => Promise<boolean> }) {
  const [granted, setGranted] = useState<boolean | null>(null);
  return (
    <>
      <Button label={label} kind={granted ? 'plain' : 'main'}
        onPress={() => ask().then(setGranted, (e) => {
          console.warn(label, e);
          setGranted(false);
        })} />
      {granted !== null && <Notice tone={granted ? 'ok' : 'warn'}>{granted ? t.granted : t.refused}</Notice>}
    </>
  );
}

const askLocation = async () => {
  const first = await Location.requestForegroundPermissionsAsync();
  if (first.granted) await Location.requestBackgroundPermissionsAsync().catch(() => null);
  return first.granted;
};

/** Three cards on the first launch, each of which can be skipped. */
export function Setup({ prefs, onChange, packUrl, onDone }: {
  prefs: Prefs; onChange: Change; packUrl: string; onDone: () => void;
}) {
  const [card, setCard] = useState(0);
  const size = usePackSize(packUrl);
  const next = () => (card === 2 ? onDone() : setCard(card + 1));
  return (
    <Page key={card} title={t.setupTitle[card]} onBack={card ? () => setCard(card - 1) : undefined}>
      <View style={s.row} accessible accessibilityLabel={ltr(`${card + 1} / 3`)}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= card ? C.action : C.line }} />
        ))}
      </View>
      {card === 0 && <DisplayChoices prefs={prefs} onChange={onChange} />}
      {card === 1 && <HikerChoices prefs={prefs} onChange={onChange} />}
      {card === 2 && (
        <>
          <Section title={t.offline}>
            <Text style={s.body}>{size === null ? t.packSizeUnknown : t.packSize(size)}</Text>
            <PackCard packUrl={packUrl} />
          </Section>
          <View style={{ gap: 8 }}>
            <Text style={s.body}>{t.locationWhy}</Text>
            <Permission label={t.allowLocation} ask={askLocation} />
            <Permission label={t.allowAlerts} ask={async () => !!(await device?.requestAlerts())} />
            <Button label={t.testVoice} onPress={testVoice} />
          </View>
        </>
      )}
      <View style={s.row}>
        <Button label={t.skip} onPress={next} />
        <Button label={card === 2 ? t.done : t.next} kind="main" onPress={next} />
      </View>
    </Page>
  );
}
