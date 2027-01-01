import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmergencyCard } from './app/EmergencyCard';
import { finishHike } from './app/finishHike';
import { HikeSummary, type Finished } from './app/HikeSummary';
import { MapScreen, type MapMode } from './app/MapScreen';
import { OfflineScreen } from './app/OfflineScreen';
import { SettingsScreen } from './app/SettingsScreen';
import { Setup } from './app/Setup';
import { F, optical, useAppFonts } from './app/fonts';
import { Icon, type IconName } from './app/icons';
import { C, isNight } from './app/theme';
import { TreksScreen } from './app/TreksScreen';
import { Button, Notice, s } from './app/ui';
import { usePlan } from './app/usePlan';
import device from './modules/device';
import { reminderTimes } from './src/core/expiry';
import type { Prefs } from './src/core/prefs';
import type { Trek } from './src/core/trek';
import { load, save } from './src/data/db';
import { installedPack } from './src/data/pack';
import { loadPrefs, savePrefs } from './src/data/prefs';
import { current, resume, subscribe } from './src/data/session';
import { emptyTrek } from './src/data/treks';
import { t } from './src/i18n';
import { time } from './src/i18n/format';

/** With a free Apple account the app stops opening after 7 days, so say so two days and half a day before. */
async function remindBeforeExpiry(): Promise<void> {
  const expiry = device?.installExpiry();
  const due = expiry ? reminderTimes(expiry, Date.now()) : [];
  if (!device || !due.length || !(await device.requestAlerts())) return;
  for (const { hours, at } of due) {
    await device.remind(`expiry-${hours}`, hours === 48 ? t.expiry48 : t.expiry12, t.expiryBody, at);
  }
}

const defaultUrl = (Constants.expoConfig?.extra?.packUrl as string | undefined) ?? '';

type Tab = Extract<IconName, 'map' | 'treks' | 'offline' | 'settings'>;
const TABS: [Tab, string][] = [['map', t.tabMap], ['treks', t.tabTreks], ['offline', t.tabOffline], ['settings', t.tabSettings]];

function TabBar({ tab, onTab }: { tab: Tab; onTab: (tab: Tab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.hairline, paddingBottom: insets.bottom }}>
      {TABS.map(([key, name]) => (
        <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === tab }} onPress={() => onTab(key)}
          style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
          <Icon name={key} colour={key === tab ? C.action : C.soft} />
          <Text style={{ fontFamily: key === tab ? F.bold : F.semi, fontSize: optical(12), color: key === tab ? C.action : C.soft }}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Shell() {
  const [packUrl, setPackUrl] = useState(() => load<string>('pack-url') || defaultUrl);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  // People who already have the map have been through the first launch.
  const [setup, setSetup] = useState(() => !load<boolean>('setup-done') && !installedPack());
  const [tab, setTab] = useState<Tab>('map');
  const [mode, setMode] = useState<MapMode>('home');
  const [sos, setSos] = useState(false);
  const [finished, setFinished] = useState<Finished | null>(null);
  /** A recording found on start-up: iOS may have closed the app in the middle of a hike. */
  const [recovered, setRecovered] = useState(() => {
    const session = current()?.session;
    return session?.kind === 'hike' ? { track: session.track, started: session.started ?? Date.now() } : null;
  });
  const [, redraw] = useState(0);
  useEffect(() => subscribe(() => redraw((n) => n + 1)), []);

  const failed = useCallback((e: unknown) => console.warn(e), []);
  const plan = usePlan(installedPack()?.built, prefs, failed);

  useEffect(() => {
    resume().catch((e) => console.warn('resume', e));
    remindBeforeExpiry().catch((e) => console.warn('reminder', e));
  }, []);

  const change = (next: Prefs) => {
    savePrefs(next);
    setPrefs(next);
  };
  const openTrek = (trek: Trek, next: MapMode) => {
    plan.open(trek);
    setMode(next);
    setTab('map');
  };
  const url = (next: string) => {
    setPackUrl(next);
    save('pack-url', next);
  };

  if (setup) {
    return (
      <Setup prefs={prefs} onChange={change} packUrl={packUrl} onDone={() => {
        save('setup-done', true);
        setSetup(false);
      }} />
    );
  }

  const walking = current()?.session.kind === 'hike';
  // Planning, navigating and SOS take the whole screen.
  const tabs = !walking && !(tab === 'map' && mode !== 'home');

  return (
    <View style={{ flex: 1, backgroundColor: C.sheet }}>
      <View style={{ flex: 1 }}>
        {(walking || tab === 'map') && (
          <MapScreen packUrl={packUrl} prefs={prefs} onPrefs={change} plan={plan} mode={mode} onMode={setMode}
            onSos={() => setSos(true)} onFinished={setFinished} />
        )}
        {!walking && tab === 'treks' && (
          <TreksScreen current={plan.trek} onOpen={(trek) => openTrek(trek, 'brief')} onNew={() => openTrek(emptyTrek(), 'plan')} />
        )}
        {!walking && tab === 'offline' && <OfflineScreen packUrl={packUrl} onPackUrl={url} onPackChanged={() => redraw((n) => n + 1)} />}
        {!walking && tab === 'settings' && <SettingsScreen prefs={prefs} onChange={change} />}
      </View>
      {tabs && <TabBar tab={tab} onTab={setTab} />}
      {/* Mid-screen, over the map: the top holds the navigation banner and SOS. */}
      {walking && recovered !== null && current()?.session.track === recovered.track && (
        <View style={{ position: 'absolute', top: '45%', start: 12, end: 12, gap: 8 }}>
          <Notice tone="warn">{t.recovered(time(new Date(recovered.started)))}</Notice>
          <View style={s.row}>
            <Button label={t.resumeRec} kind="main" onPress={() => setRecovered(null)} />
            <Button label={t.finishSave} onPress={() => {
              setRecovered(null);
              finishHike(prefs.walker).then((done) => done && setFinished(done), failed);
            }} />
          </View>
        </View>
      )}
      {sos && <EmergencyCard onClose={() => setSos(false)} />}
      {finished && <HikeSummary done={finished} prefs={prefs} onChange={change} onClose={() => setFinished(null)} />}
    </View>
  );
}

export default function App() {
  if (!useAppFonts()) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <Shell />
    </SafeAreaProvider>
  );
}
