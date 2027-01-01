import { useState } from 'react';
import { Text, View } from 'react-native';
import { lineLength, type LngLat } from '../src/core/geo';
import { checkedRecently, dryStretch, isWater, type Checks, type Found } from '../src/core/places';
import { dayKey } from '../src/core/weather';
import { walkingMinutes, type Walker } from '../src/core/walktime';
import { sliceProfile } from '../src/core/stages';
import type { Profile } from '../src/core/elevation';
import { setWaterCheck, waterChecks } from '../src/data/treks';
import { t } from '../src/i18n';
import { dayName, placeName } from '../src/i18n/format';
import { Button, Notice, s, Section } from './ui';

/** Litres to carry over a stretch, rounded up to the next half litre. */
export const litresFor = (minutes: number, perHour: number) => Math.ceil((minutes / 60) * perHour * 2) / 2;

const flags = (p: Found, checks: Checks, today: string) => [
  isWater(p) && (p.class === 'spring' || p.class === 'well' || p.class === 'cistern') && !checkedRecently(p, checks, today)
    ? t.unverified : null,
  p.seasonal === 'yes' || p.intermittent === 'yes' ? t.seasonal : null,
  p.drinkable === 'no' ? t.notDrinkable : null,
  checks[p.id] ? t.checkedOn(dayName(checks[p.id])) : null,
].filter(Boolean).join(' · ');

/** Water, campsites, shelters, viewpoints and shops beside the route. */
export function PlacesSection({ day, line, profile, found, walker, litresPerHour, onSleep }: {
  /** The day you will be walking: a water check must still be fresh then. */
  day: string; line: LngLat[]; profile: Profile | null; found: Found[] | null; walker: Walker; litresPerHour: number;
  onSleep: (along: number) => void;
}) {
  const [checks, setChecks] = useState(waterChecks);
  if (!found) return <Section title={t.water}><Notice danger>{t.noPlaces}</Notice></Section>;
  const today = dayKey(new Date());
  const dry = dryStretch(found, lineLength(line), checks, day);
  // Without heights, the flat rule still gives a usable lower bound.
  const minutes = profile ? walkingMinutes(sliceProfile(profile, dry.from, dry.to), walker)
    : ((dry.to - dry.from) / 1000 / walker.flatSpeed) * 60;
  return (
    <>
      <Section title={t.water}>
        <Notice danger>
          {t.dry(t.km(dry.to - dry.from), t.km(dry.from), t.km(dry.to), String(litresFor(minutes, litresPerHour)))}
        </Notice>
        <Text style={s.caption}>{t.waterRule}</Text>
      </Section>
      <Section title={t.nearRoute}>
        {!found.length && <Text style={s.body}>{t.nothingNear}</Text>}
        {found.map((p) => {
          const note = flags(p, checks, day);
          const sleeps = p.class === 'camp_site' || p.class === 'shelter';
          return (
            <View key={p.id} style={{ gap: 4 }}>
              <Text style={s.body}>{[t.kinds[p.class], placeName(p)].filter(Boolean).join(' · ')}</Text>
              <Text style={s.caption}>
                {[t.atKm(t.km(p.along)), t.offRouteBy(t.km(p.offset)), note].filter(Boolean).join(' · ')}
              </Text>
              {isWater(p) && (
                <View style={s.row}>
                  <Button label={checks[p.id] ? t.unmark : t.sawWater}
                    onPress={() => setChecks(setWaterCheck(p.id, checks[p.id] ? null : today))} />
                </View>
              )}
              {sleeps && <View style={s.row}><Button label={t.sleepHere} onPress={() => onSleep(p.along)} /></View>}
            </View>
          );
        })}
      </Section>
    </>
  );
}
