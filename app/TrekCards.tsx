import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { lineLength } from '../src/core/geo';
import { trekLine, type Trek } from '../src/core/trek';
import { trackPoints, type Recorded } from '../src/data/db';
import { t } from '../src/i18n';
import { date, dateTime } from '../src/i18n/format';
import { isVerified } from './offlineReady';
import { Thumbnail } from './Thumbnail';
import { Button, Card, LevelPill, Pill, s } from './ui';
import { useTrekFacts } from './useTrekFacts';
import { C } from './theme';

export function TrekCard({ trek, current, onOpen, onShare, onRemove }: {
  trek: Trek; current: boolean; onOpen: () => void; onShare: () => void; onRemove: () => void;
}) {
  const line = useMemo(() => trekLine(trek), [trek]);
  const facts = useTrekFacts(trek, line);
  const figures = [t.km(lineLength(line)), facts?.climb != null ? `↑${t.metres(facts.climb)}` : null, date(new Date(trek.updated))];
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Thumbnail line={line} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.heading}>{trek.name || t.untitled}</Text>
          <Text style={[s.body, s.numbers]}>{figures.filter(Boolean).join(' · ')}</Text>
          <View style={s.row}>
            {facts?.level && facts.level !== 'unmapped' && <LevelPill level={facts.level} />}
            {isVerified(trek, line) && <Pill label={t.verified} colour={C.action} />}
          </View>
          {facts && !facts.level && <Text style={s.caption}>{t.difficultyUnchecked}</Text>}
        </View>
      </View>
      <View style={s.row}>
        <Button label={t.open} kind={current ? 'main' : 'plain'} onPress={onOpen} />
        <Button label={t.shareTrek} onPress={onShare} />
        <Button label={t.remove} onPress={onRemove} />
      </View>
    </Card>
  );
}

export function TrackCard({ track, onShare, onRemove }: { track: Recorded; onShare: () => void; onRemove: () => void }) {
  const line = useMemo(() => trackPoints(track.id).map((p) => p.point), [track.id]);
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Thumbnail line={line} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.heading}>{dateTime(track.started)}</Text>
          <Text style={[s.body, s.numbers]}>
            {`${t.km(lineLength(line))} · ${t.duration((track.ended - track.started) / 60_000)}`}
          </Text>
        </View>
      </View>
      <View style={s.row}>
        <Button label={t.shareTrek} onPress={onShare} />
        <Button label={t.remove} onPress={onRemove} />
      </View>
    </Card>
  );
}
