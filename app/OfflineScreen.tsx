import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import device from '../modules/device';
import { climbStats } from '../src/core/elevation';
import { lineLength, type LngLat } from '../src/core/geo';
import { DEFAULT_PREFS } from '../src/core/prefs';
import { load, lockedStats, save } from '../src/data/db';
import { installedPack, packFile, packPlaces, warningAreas } from '../src/data/pack';
import { profileOf, routeBetween } from '../src/data/router';
import { begin, current, finish, subscribe } from '../src/data/session';
import { savedTreks, shareBundle } from '../src/data/treks';
import { t } from '../src/i18n';
import { dateTime } from '../src/i18n/format';
import { PackCard } from './PackCard';
import { Button, Field, Notice, Page, s, Section } from './ui';

const MASADA_FOOT: LngLat = [35.3635, 31.3125];
const MASADA_TOP: LngLat = [35.354, 31.3157];
/** The two ends are about 970 m apart, so a shorter answer means the map has no trail there. */
const MASADA_MIN_M = 800;

type Result = { name: string; ok: boolean; detail?: string };

const attempt = async (name: string, run: () => Promise<string | undefined>): Promise<Result> => {
  try {
    return { name, ok: true, detail: await run() };
  } catch (e) {
    return { name, ok: false, detail: String(e) };
  }
};

/** Everything here reads the phone only: the local router is always used once the pack is installed. */
async function selfTest(): Promise<Result[]> {
  const must = <T,>(value: T | null | undefined | false): T => {
    if (!value) throw new Error(t.missing);
    return value;
  };
  return [
    await attempt(t.testMap, async () => {
      const pack = must(installedPack());
      must(pack.files.every((f) => packFile(f.path).exists && packFile(f.path).size === f.size));
      return undefined;
    }),
    await attempt(t.testRoute, async () => {
      must(installedPack());
      const started = Date.now();
      const line = await routeBetween(MASADA_FOOT, MASADA_TOP, DEFAULT_PREFS.maxDifficulty);
      if (lineLength(line) < MASADA_MIN_M) throw new Error(t.testNoMasada);
      const profile = must(await profileOf(line));
      return t.step2Ok(t.km(lineLength(line)), t.metres(climbStats(profile).climb), Date.now() - started);
    }),
    await attempt(t.testPlaces, async () => void must(await packPlaces())),
    await attempt(t.testAreas, async () => void must(await warningAreas())),
  ];
}

export function OfflineScreen({ packUrl, onPackUrl, onPackChanged }: {
  packUrl: string; onPackUrl: (url: string) => void; onPackChanged: () => void;
}) {
  const [results, setResults] = useState<Result[] | null>(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gpsTrack, setGpsTrack] = useState<number | null>(() => load<number>('gps-test-track'));
  const [, redraw] = useState(0);
  useEffect(() => subscribe(() => redraw((n) => n + 1)), []);

  const session = current()?.session;
  const gpsRunning = session?.kind === 'gps-test';
  const locked = gpsTrack === null ? null : lockedStats(gpsTrack);
  const expiry = device?.installExpiry() ?? null;
  const left = expiry === null ? 0 : Math.max(0, expiry - Date.now());
  const treks = savedTreks();
  const failed = (e: unknown) => setError(`${t.error}: ${String(e)}`);

  const runTest = async () => {
    setTesting(true);
    setResults(null);
    setResults(await selfTest());
    setTesting(false);
  };
  const toggleGps = async () => {
    setError(null);
    try {
      if (gpsRunning) return void (await finish());
      if (!(await begin('gps-test', null))) return setError(t.locationDenied);
      const track = current()!.session.track;
      save('gps-test-track', track);
      setGpsTrack(track);
    } catch (e) {
      failed(e);
    }
  };

  return (
    <Page title={t.tabOffline}>
      <Section title={t.offline}>
        <PackCard packUrl={packUrl} onChanged={onPackChanged} />
        <Text style={s.caption}>{t.packUrl}</Text>
        <Field label={t.packUrl} value={packUrl} onChangeText={onPackUrl} autoCapitalize="none" autoCorrect={false}
          keyboardType="url" style={{ textAlign: 'left', writingDirection: 'ltr', fontSize: 13 }} />
      </Section>
      <Section title={t.selfTest}>
        <Button label={t.selfTest} busy={testing} onPress={runTest} />
        {results?.map((r) => (
          <Notice key={r.name} tone={r.ok ? 'ok' : 'danger'}>
            {`${r.ok ? '✓' : '✗'} ${r.name}: ${r.ok ? t.passed : t.failed}${r.detail ? `\n${r.detail}` : ''}`}
          </Notice>
        ))}
      </Section>
      <Section title={t.backupAll}>
        <Button label={t.backupAll} disabled={!treks.length}
          onPress={() => shareBundle('pillar-of-fire-backup', treks).catch(failed)} />
        {!treks.length && <Text style={s.caption}>{t.noTreks}</Text>}
      </Section>
      <Section title={t.expiry}>
        {expiry === null ? <Text style={s.body}>{t.expiryNone}</Text> : (
          <Notice tone={left < 48 * 3_600_000 ? 'warn' : 'info'}>
            {`${t.expiresIn(Math.floor(left / 86_400_000), Math.floor((left % 86_400_000) / 3_600_000))} · ${dateTime(expiry)}`}
          </Notice>
        )}
      </Section>
      <Section title={t.deviceChecks}>
        <Text style={s.heading}>{t.step1}</Text>
        <Text style={s.body}>{t.step1Body}</Text>
        <View style={{ gap: 8 }}>
          <Text style={s.heading}>{t.step3}</Text>
          <Text style={s.body}>{t.step3Body}</Text>
          <Button label={gpsRunning ? t.step3Stop : t.step3Start} disabled={session?.kind === 'hike'} onPress={toggleGps} />
          {locked && (
            <Notice>{`${t.step3Result(locked.fixes, locked.gap)}\n${locked.fixes >= 20 ? t.step3Ok : t.step3Wait}`}</Notice>
          )}
        </View>
        {error && <Notice tone="danger">{error}</Notice>}
      </Section>
    </Page>
  );
}
