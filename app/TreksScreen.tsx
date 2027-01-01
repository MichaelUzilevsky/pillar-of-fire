import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { lineLength } from '../src/core/geo';
import { writeGpx } from '../src/core/gpx';
import { trekLine, trekToGpx, type Trek } from '../src/core/trek';
import { deleteTrack, recordedTracks, trackPoints } from '../src/data/db';
import { shareGpx } from '../src/data/share';
import { deleteTrek, importGpx, savedTreks } from '../src/data/treks';
import { t } from '../src/i18n';
import { date, dateTime } from '../src/i18n/format';
import { Button, Notice, s, Screen, Section } from './ui';

const confirmDelete = (name: string, remove: () => void) =>
  Alert.alert(t.removeAsk(name), undefined, [
    { text: t.cancel, style: 'cancel' },
    { text: t.remove, style: 'destructive', onPress: remove },
  ]);

export function TreksScreen({ current, onOpen, onNew, onClose }: {
  current: Trek; onOpen: (trek: Trek) => void; onNew: () => void; onClose: () => void;
}) {
  const [treks, setTreks] = useState(savedTreks);
  const [tracks, setTracks] = useState(recordedTracks);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const trek = await importGpx();
      if (trek) onOpen(trek);
    } catch (e) {
      console.warn('import', e);
      setError(t.importFailed);
    }
  };
  const share = (name: string, gpx: string) => shareGpx(name, gpx).catch((e) => setError(`${t.error}: ${String(e)}`));

  return (
    <Screen title={t.treks} onClose={onClose}>
      <View style={s.row}>
        <Button label={t.newTrek} kind="main" onPress={onNew} />
        <Button label={t.importGpx} onPress={load} />
      </View>
      {error && <Notice danger>{error}</Notice>}
      <Section title={t.savedTreks}>
        {!treks.length && <Text style={s.caption}>{t.noTreks}</Text>}
        {treks.map((trek) => (
          <View key={trek.id} style={{ gap: 6 }}>
            <Text style={s.body}>
              {`${trek.name || t.untitled} · ${t.km(lineLength(trekLine(trek)))} · ${date(new Date(trek.updated))}`}
            </Text>
            <View style={s.row}>
              <Button label={t.open} kind={trek.id === current.id ? 'main' : 'plain'} onPress={() => onOpen(trek)} />
              <Button label={t.share} onPress={() => share(trek.name || t.untitled, trekToGpx(trek))} />
              <Button label={t.remove} onPress={() => confirmDelete(trek.name || t.untitled, () => {
                deleteTrek(trek.id);
                setTreks(savedTreks());
                // The map would save it straight back, so it gets a fresh trek instead.
                if (trek.id === current.id) onNew();
              })} />
            </View>
          </View>
        ))}
      </Section>
      <Section title={t.recorded}>
        {!tracks.length && <Text style={s.caption}>{t.noRecorded}</Text>}
        {tracks.map((track) => {
          const name = dateTime(track.started);
          return (
            <View key={track.id} style={{ gap: 6 }}>
              <Text style={s.body}>{`${name} · ${t.duration((track.ended - track.started) / 60_000)}`}</Text>
              <View style={s.row}>
                <Button label={t.share} onPress={() => {
                  const day = new Date(track.started).toISOString().slice(0, 10);
                  share(`pillar-of-fire-${day}-${track.id}`, writeGpx(name, trackPoints(track.id)));
                }} />
                <Button label={t.remove} onPress={() => confirmDelete(name, () => {
                  deleteTrack(track.id);
                  setTracks(recordedTracks());
                })} />
              </View>
            </View>
          );
        })}
      </Section>
    </Screen>
  );
}
