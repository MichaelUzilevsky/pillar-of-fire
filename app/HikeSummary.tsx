import { useState } from 'react';
import { Text, View } from 'react-native';
import device from '../modules/device';
import { factorFrom, type Sample } from '../src/core/calibration';
import { writeGpx, type TrackPoint } from '../src/core/gpx';
import type { Prefs } from '../src/core/prefs';
import type { Summary } from '../src/core/summary';
import { load, save } from '../src/data/db';
import { savedTreks, shareBundle, shareGpx } from '../src/data/treks';
import { t } from '../src/i18n';
import { Button, Notice, s, Screen, Stat } from './ui';

export type Finished = { track: number; points: TrackPoint[]; summary: Summary };

const SOON_MS = 48 * 3_600_000;

/** After a hike: what happened, whether to learn from it, and a backup before the install expires. */
export function HikeSummary({ done, prefs, onChange, onClose }: {
  done: Finished; prefs: Prefs; onChange: (next: Prefs) => void; onClose: () => void;
}) {
  const [answered, setAnswered] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { summary } = done;
  const expiry = device?.installExpiry() ?? null;
  const share = (run: Promise<void>) => run.catch((e) => setError(`${t.error}: ${String(e)}`));
  const ratio = summary.predictedMin && summary.predictedMin > 30 && summary.movingMin > 0
    // The prediction already included your learned factor; the sample compares with the plain formula.
    ? Math.min(2.5, Math.max(0.5, (summary.movingMin / summary.predictedMin) * prefs.walker.factor)) : null;

  const record = (use: boolean) => {
    const samples = [...(load<Sample[]>('calibration') ?? []), { track: done.track, time: Date.now(), ratio: ratio!, use }];
    save('calibration', samples);
    onChange({ ...prefs, walker: { ...prefs.walker, factor: factorFrom(samples) } });
    setAnswered(true);
  };

  return (
    <Screen title={t.summary} onClose={onClose}>
      <View style={s.row}>
        <Stat label={t.distance} value={t.km(summary.metres)} />
        <Stat label={t.moving} value={t.duration(summary.movingMin)} />
        <Stat label={t.paused} value={t.duration(summary.pausedMin)} />
      </View>
      <View style={s.row}>
        {summary.predictedMin !== null && <Stat label={t.predicted} value={t.duration(summary.predictedMin)} />}
        {summary.climbDem !== null && <Stat label={t.climbDem} value={t.metres(summary.climbDem)} />}
        {summary.climbGps !== null && <Stat label={t.climbGps} value={t.metres(summary.climbGps)} />}
      </View>
      <Text style={s.caption}>{t.estimate}</Text>
      {summary.batteryPerHour !== null && <Text style={s.body}>{t.batteryRate(summary.batteryPerHour.toFixed(1))}</Text>}
      {prefs.calibrate && ratio !== null && (answered ? <Notice tone="ok">{t.paceSaved}</Notice> : (
        <View style={s.row}>
          <Button label={t.applyPace} kind="main" onPress={() => record(true)} />
          <Button label={t.skipDay} onPress={() => record(false)} />
        </View>
      ))}
      {done.points.length > 1 && (
        <Button label={t.shareGpxFile} onPress={() => {
          const name = `pillar-of-fire-${new Date().toISOString().slice(0, 10)}`;
          share(shareGpx(name, writeGpx(name, done.points)));
        }} />
      )}
      {expiry !== null && expiry - Date.now() < SOON_MS && (
        <>
          <Notice tone="warn">{t.backupNow}</Notice>
          <Button label={t.backupAll} disabled={!savedTreks().length}
            onPress={() => share(shareBundle('pillar-of-fire-backup', savedTreks()))} />
        </>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </Screen>
  );
}
