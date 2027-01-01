import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import device from '../modules/device';
import { climbStats } from '../src/core/elevation';
import { lineLength, type LngLat } from '../src/core/geo';
import { DEFAULT_PREFS } from '../src/core/prefs';
import { load, lockedStats, save } from '../src/data/db';
import { installedPack, installPack, PackError, type Progress } from '../src/data/pack';
import { profileOf, routeBetween } from '../src/data/router';
import type { Language } from '../src/core/language';
import { begin, current, finish, subscribe } from '../src/data/session';
import { chooseLanguage, language, t } from '../src/i18n';
import { Button, C, Notice, s } from './ui';

// Each language is named in itself, so it can be found whichever one is showing.
const LANGUAGES: [Language, string][] = [['en', 'English'], ['he', 'עברית']];
const MASADA_FOOT: LngLat = [35.3635, 31.3125];
const MASADA_TOP: LngLat = [35.354, 31.3157];
const day = (d: Date) => d.toLocaleDateString(language === 'he' ? 'he-IL' : 'en-GB');

async function isOnline(): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 4000);
  try {
    await fetch('https://www.openstreetmap.org/robots.txt', { signal: abort.signal, cache: 'no-store' });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export default function ChecksScreen({ packUrl, onPackUrl, onClose }: {
  packUrl: string; onPackUrl: (url: string) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [pack, setPack] = useState(installedPack);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [packError, setPackError] = useState<string | null>(null);
  const [routeTest, setRouteTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [gpsTrack, setGpsTrack] = useState<number | null>(() => load<number>('gps-test-track'));
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [, redraw] = useState(0);
  useEffect(() => subscribe(() => redraw((n) => n + 1)), []);

  const session = current()?.session;
  const gpsRunning = session?.kind === 'gps-test';
  const locked = gpsTrack === null ? null : lockedStats(gpsTrack);
  const expiry = device?.installExpiry() ?? null;

  const pickLanguage = (next: Language) => {
    if (next !== language) chooseLanguage(next).catch((e) => setPackError(`${t.error}: ${String(e)}`));
  };

  const download = async () => {
    setPackError(null);
    setProgress({ phase: 'checking', fraction: 0 });
    try {
      setPack(await installPack(packUrl, setProgress));
    } catch (e) {
      setPackError(e instanceof PackError ? t.packErrors[e.kind] : `${t.error}: ${String(e)}`);
    } finally {
      setProgress(null);
    }
  };

  const testRoute = async () => {
    setTesting(true);
    setRouteTest(null);
    try {
      if (await isOnline()) return setRouteTest({ ok: false, text: t.step2Online });
      const started = Date.now();
      const line = await routeBetween(MASADA_FOOT, MASADA_TOP, DEFAULT_PREFS.maxDifficulty);
      const profile = await profileOf(line);
      if (!profile) return setRouteTest({ ok: false, text: `${t.step2Fail}: ${t.noHeights}` });
      const ms = Date.now() - started;
      setRouteTest({ ok: true, text: t.step2Ok(t.km(lineLength(line)), t.metres(climbStats(profile).climb), ms) });
    } catch (e) {
      setRouteTest({ ok: false, text: `${t.step2Fail}: ${String(e)}` });
    } finally {
      setTesting(false);
    }
  };

  const toggleGps = async () => {
    setGpsError(null);
    try {
      if (gpsRunning) return void (await finish());
      if (!(await begin('gps-test', null))) return setGpsError(t.locationDenied);
      const track = current()!.session.track;
      save('gps-test-track', track);
      setGpsTrack(track);
    } catch (e) {
      setGpsError(`${t.error}: ${String(e)}`);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.card }}
      contentContainerStyle={{ padding: 20, gap: 24, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ gap: 12 }}>
        {/* A row, so the button's flexGrow acts on width and not height. */}
        <View style={{ flexDirection: 'row', alignSelf: 'flex-start' }}><Button label={t.close} disabled={!!progress} onPress={onClose} /></View>
        <Text style={s.title} accessibilityRole="header">{t.checksTitle}</Text>
        <Text style={s.caption}>{t.language}</Text>
        <View style={s.row}>
          {LANGUAGES.map(([code, name]) => (
            <Button key={code} label={name} kind={code === language ? 'main' : 'plain'} disabled={!!progress}
              onPress={() => pickLanguage(code)} />
          ))}
        </View>
        <Text style={s.body}>
          {pack
            ? t.packReady(Math.round(pack.files.reduce((n, f) => n + f.size, 0) / 1e6), day(new Date(pack.built)))
            : t.packNone}
        </Text>
        <Text style={s.caption}>{t.packUrl}</Text>
        <TextInput
          style={styles.input} value={packUrl} onChangeText={onPackUrl} editable={!progress}
          autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://"
          accessibilityLabel={t.packUrl}
        />
        {progress ? (
          <Notice>{progress.phase === 'checking' ? t.checking : t.downloading(Math.floor(progress.fraction * 100))}</Notice>
        ) : (
          <Button label={pack ? t.update : t.download} kind="main" onPress={download} />
        )}
        {packError && <Notice danger>{packError}</Notice>}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.heading}>{t.step1}</Text>
        <Text style={s.body}>{t.step1Body}</Text>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.heading}>{t.step2}</Text>
        <Button label={t.step2Run} busy={testing} disabled={!pack} onPress={testRoute} />
        {routeTest && <Notice danger={!routeTest.ok}>{routeTest.text}</Notice>}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.heading}>{t.step3}</Text>
        <Text style={s.body}>{t.step3Body}</Text>
        <Button label={gpsRunning ? t.step3Stop : t.step3Start} disabled={session?.kind === 'hike'} onPress={toggleGps} />
        {locked && (
          <Notice>{`${t.step3Result(locked.fixes, locked.gap)}\n${locked.fixes >= 20 ? t.step3Ok : t.step3Wait}`}</Notice>
        )}
        {gpsError && <Notice danger>{gpsError}</Notice>}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.heading}>{t.expiry}</Text>
        <Text style={s.body}>
          {expiry ? t.expiryOn(day(new Date(expiry)), Math.max(0, Math.floor((expiry - Date.now()) / 86_400_000))) : t.expiryNone}
        </Text>
      </View>
      <Text style={s.caption}>{t.credits}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, fontSize: 15,
    color: C.ink, backgroundColor: '#fff', textAlign: 'left', writingDirection: 'ltr',
  },
});
