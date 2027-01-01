import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { isWater, recentCheck, type Place, type WaterState } from '../src/core/places';
import type { Prefs } from '../src/core/prefs';
import { dayKey } from '../src/core/weather';
import { heightOf } from '../src/data/router';
import { setWaterCheck, waterChecks } from '../src/data/treks';
import type { MyPosition } from '../src/data/position';
import { t } from '../src/i18n';
import { coords, dayName, placeName } from '../src/i18n/format';
import { distanceTo } from './MapCanvas';
import { Button, Notice, s } from './ui';

const NATURAL = ['spring', 'well', 'cistern'];

/** Two taps to record what you found at a water source: open it, then press the state. */
export function LogWater({ place, onLogged }: { place: Place; onLogged: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.caption}>{t.markChecked}</Text>
      <View style={s.row}>
        {(['flowing', 'low', 'dry'] as WaterState[]).map((state) => (
          <Button key={state} label={t.states[state]} onPress={() => {
            setWaterCheck(place.id, state);
            onLogged();
          }} />
        ))}
      </View>
    </View>
  );
}

export function PlaceCard({ place, me, prefs, onStart, onClose }: {
  place: Place; me: MyPosition | null; prefs: Prefs; onStart: () => void; onClose: () => void;
}) {
  const [height, setHeight] = useState<number | null>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    setHeight(null);
    heightOf(place.point).then(setHeight, (e) => console.warn('height', e));
  }, [place.id]);
  const checks = waterChecks();
  const seen = recentCheck(place, checks, dayKey(new Date()), prefs.springTrustDays);
  const last = checks[place.id];
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.heading}>{[t.kinds[place.class], placeName(place)].filter(Boolean).join(' · ')}</Text>
      <Text style={[s.caption, s.numbers]}>
        {[height === null ? null : t.elevationAt(t.metres(height)), me && distanceTo(me.point, place.point), coords(place.point, prefs.coords)]
          .filter(Boolean).join(' · ')}
      </Text>
      {NATURAL.includes(place.class) && !seen && <Notice tone="warn">{t.unverifiedSpring}</Notice>}
      {(place.class === 'water_tap' || place.class === 'drinking_water') && <Text style={s.body}>{t.tapNote}</Text>}
      {place.drinkable === 'no' && <Notice tone="warn">{t.notDrinkable}</Notice>}
      {(place.seasonal === 'yes' || place.intermittent === 'yes') && <Notice tone="warn">{t.seasonal}</Notice>}
      {last && <Text style={s.body}>{t.checkedState(t.states[last.state], dayName(last.day))}</Text>}
      {isWater(place) && <LogWater place={place} onLogged={() => redraw((n) => n + 1)} />}
      <View style={s.row}>
        <Button label={t.close} onPress={onClose} />
        <Button label={t.startHere} kind="main" onPress={onStart} />
      </View>
    </View>
  );
}
