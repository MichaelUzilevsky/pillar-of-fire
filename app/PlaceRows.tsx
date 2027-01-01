import { useState } from 'react';
import { Text, View } from 'react-native';
import { isWater, recentCheck, type Found } from '../src/core/places';
import type { Prefs } from '../src/core/prefs';
import { t } from '../src/i18n';
import { dayName, placeName } from '../src/i18n/format';
import { waterChecks } from '../src/data/treks';
import { LogWater } from './PlaceCard';
import { Button, s, Section } from './ui';

/** Water, campsites, shelters, viewpoints and shops beside the route. */
export function PlaceRows({ found, prefs, day, onSleep }: {
  found: Found[];
  prefs: Prefs;
  /** The day you will be walking: a water check must still be fresh then. */
  day: string;
  onSleep: (along: number) => void;
}) {
  const [, redraw] = useState(0);
  const [logging, setLogging] = useState<string | null>(null);
  const checks = waterChecks();
  return (
    <Section title={t.nearRoute}>
      {!found.length && <Text style={s.body}>{t.nothingNear}</Text>}
      {found.map((p) => {
        const seen = recentCheck(p, checks, day, prefs.springTrustDays);
        const last = checks[p.id];
        const note = [
          ['spring', 'well', 'cistern'].includes(p.class) && !seen ? t.unverified : null,
          p.seasonal === 'yes' || p.intermittent === 'yes' ? t.seasonal : null,
          p.drinkable === 'no' ? t.notDrinkable : null,
          last ? t.checkedState(t.states[last.state], dayName(last.day)) : null,
        ];
        return (
          <View key={p.id} style={{ gap: 4 }}>
            <Text style={s.body}>{[t.kinds[p.class], placeName(p)].filter(Boolean).join(' · ')}</Text>
            <Text style={s.caption}>{[t.atKm(t.km(p.along)), t.offRouteBy(t.km(p.offset)), ...note].filter(Boolean).join(' · ')}</Text>
            {isWater(p) && (logging === p.id
              ? <LogWater place={p} onLogged={() => { setLogging(null); redraw((n) => n + 1); }} />
              : <View style={s.row}><Button label={t.logWater} onPress={() => setLogging(p.id)} /></View>)}
            {(p.class === 'camp_site' || p.class === 'shelter') && (
              <View style={s.row}><Button label={t.sleepHere} onPress={() => onSleep(p.along)} /></View>
            )}
          </View>
        );
      })}
    </Section>
  );
}
