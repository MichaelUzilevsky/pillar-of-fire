import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { climbStats } from '../src/core/elevation';
import { lineLength } from '../src/core/geo';
import { writeGpx } from '../src/core/gpx';
import { trekLine, type Trek } from '../src/core/trek';
import { deleteTrack, recordedTracks, trackPoints } from '../src/data/db';
import { profileOf } from '../src/data/router';
import { deleteTrek, pickTreks, savedTreks, saveTrek, shareBundle, shareGpx } from '../src/data/treks';
import { t } from '../src/i18n';
import { dateTime } from '../src/i18n/format';
import { TrackCard, TrekCard } from './TrekCards';
import { Button, Choice, Notice, Page, s, Section } from './ui';

const confirmDelete = (name: string, remove: () => void) =>
  Alert.alert(t.removeAsk(name), undefined, [
    { text: t.cancel, style: 'cancel' },
    { text: t.remove, style: 'destructive', onPress: remove },
  ]);

/** What is in a file, shown before anything is saved. */
function Preview({ treks, onSave, onCancel }: { treks: Trek[]; onSave: () => void; onCancel: () => void }) {
  const [climbs, setClimbs] = useState<Record<string, number>>({});
  useEffect(() => {
    // Heights missing from a file come from the terrain data.
    treks.forEach((trek) => profileOf(trekLine(trek))
      .then((p) => p && setClimbs((old) => ({ ...old, [trek.id]: climbStats(p).climb })))
      .catch((e) => console.warn('preview climb', e)));
  }, [treks]);
  return (
    <Section title={t.preview}>
      {treks.map((trek) => {
        const line = trekLine(trek);
        const climb = climbs[trek.id] === undefined ? t.noClimb : `↑${t.metres(climbs[trek.id])}`;
        return <Text key={trek.id} style={s.body}>{`${trek.name || t.untitled}\n${t.previewLine(t.km(lineLength(line)), line.length, climb)}`}</Text>;
      })}
      <View style={s.row}>
        <Button label={t.cancel} onPress={onCancel} />
        <Button label={t.saveImport} kind="main" onPress={onSave} />
      </View>
    </Section>
  );
}

export function TreksScreen({ current, onOpen, onNew }: {
  current: Trek; onOpen: (trek: Trek) => void; onNew: () => void;
}) {
  const [treks, setTreks] = useState(savedTreks);
  const [tracks, setTracks] = useState(recordedTracks);
  const [picked, setPicked] = useState<Trek[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'saved' | 'recorded'>('saved');

  const pick = async () => {
    setError(null);
    try {
      setPicked(await pickTreks());
    } catch (e) {
      console.warn('import', e);
      setError(t.importFailed);
    }
  };
  const share = (run: Promise<void>) => run.catch((e) => setError(`${t.error}: ${String(e)}`));

  return (
    <Page title={t.treks}>
      <View style={s.row}>
        <Button label={t.newTrek} kind="main" onPress={onNew} />
        <Button label={t.importFile} onPress={pick} />
      </View>
      {error && <Notice tone="danger">{error}</Notice>}
      {picked && (
        <Preview treks={picked} onCancel={() => setPicked(null)} onSave={() => {
          picked.forEach(saveTrek);
          setTreks(savedTreks());
          setPicked(null);
        }} />
      )}
      <Choice value={tab} options={[['saved', t.savedTreks], ['recorded', t.recorded]]} onChange={setTab} />
      {tab === 'saved' && (
        <View style={{ gap: 12 }}>
          {!treks.length && <Text style={s.caption}>{t.noTreks}</Text>}
          {treks.map((trek) => {
            const name = trek.name || t.untitled;
            return (
              <TrekCard key={trek.id} trek={trek} current={trek.id === current.id} onOpen={() => onOpen(trek)}
                onShare={() => share(shareBundle(name, [trek]))}
                onRemove={() => confirmDelete(name, () => {
                  deleteTrek(trek.id);
                  setTreks(savedTreks());
                  // The map would save it straight back, so it gets a fresh trek instead.
                  if (trek.id === current.id) onNew();
                })} />
            );
          })}
        </View>
      )}
      {tab === 'recorded' && (
        <View style={{ gap: 12 }}>
          {!tracks.length && <Text style={s.caption}>{t.noRecorded}</Text>}
          {tracks.map((track) => {
            const name = dateTime(track.started);
            return (
              <TrackCard key={track.id} track={track}
                onShare={() => {
                  const day = new Date(track.started).toISOString().slice(0, 10);
                  share(shareGpx(`pillar-of-fire-${day}-${track.id}`, writeGpx(name, trackPoints(track.id))));
                }}
                onRemove={() => confirmDelete(name, () => {
                  deleteTrack(track.id);
                  setTracks(recordedTracks());
                })} />
            );
          })}
        </View>
      )}
    </Page>
  );
}
