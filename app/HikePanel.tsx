import { useKeepAwake } from 'expo-keep-awake';
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { daylightMargin } from '../src/core/daylight';
import { lineLength, type LngLat } from '../src/core/geo';
import { formatItm, formatLatLng } from '../src/core/grid';
import { remaining, wayBack } from '../src/core/navigate';
import { isReliable, isWater, nextAhead, placesAlong, type Found, type Place } from '../src/core/places';
import type { Prefs } from '../src/core/prefs';
import { sliceProfile } from '../src/core/stages';
import { dayKey } from '../src/core/weather';
import { compass, type Live, type Route } from '../src/data/session';
import { waterChecks } from '../src/data/treks';
import { t } from '../src/i18n';
import { placeName, time } from '../src/i18n/format';
import { Button, Notice, ProfileChart, s, Stat } from './ui';
import { REACH_M } from './usePlan';

export type Hike = Live & { route: Route };

const STOPS: Place['class'][] = ['camp_site', 'shelter', 'viewpoint', 'shop'];

const KeepAwake = () => {
  useKeepAwake();
  return null;
};

const label = (p: Found) => placeName(p) || t.kinds[p.class];

/** What you need while walking: how far, how late, where the water is. */
export function HikePanel({ hike, straightBack, prefs, places, onScrub, onSaver, onStop }: {
  hike: Hike; straightBack: boolean; prefs: Prefs; places: Place[] | null | undefined;
  onScrub: (d: number | null) => void; onSaver: () => void; onStop: () => void;
}) {
  const { route, session, last } = hike;
  const along = session.nav.along;
  const found = useMemo(() => (places ? placesAlong(route.line, places, REACH_M) : null), [places, route.line]);
  const total = useMemo(() => lineLength(route.line), [route.line]);
  // On a trek of several days, distance, arrival and dark warning are about today's end.
  const today = route.dayEnds?.find((end) => end > along + 30) ?? total;
  const left = route.profile && today > along
    ? remaining(sliceProfile(route.profile, along, today), along, prefs.walker) : null;
  const now = new Date();
  const arrival = left && new Date(now.getTime() + left.minutes * 60_000);
  const late = left && last && daylightMargin(now, left.minutes, last.point) < 0;
  const back = session.nav.offRoute && last ? wayBack(route.line, last.point) : null;
  const water = found && nextAhead(found, along, isWater);
  const stop = found && nextAhead(found, along, (p) => STOPS.includes(p.class));
  const ahead = (p: Found) => t.ahead(label(p), t.km(p.along - along));
  const where: LngLat | null = last?.point ?? null;
  return (
    <>
      {!prefs.batterySaver && <KeepAwake />}
      {back && <Notice danger>{`${t.offRoute}. ${t.wayBack(t.km(back.metres), compass(back.bearing))}`}</Notice>}
      {straightBack && <Notice danger>{t.straightBack}</Notice>}
      {late && <Notice danger>{t.darkWarning}</Notice>}
      {!route.profile && <Notice danger>{t.noArrival}</Notice>}
      <View style={s.row}>
        <Stat label={t.left} value={t.km(Math.max(0, today - along))} />
        {left && <Stat label={t.climbLeft} value={t.metres(left.climb)} />}
        {arrival && <Stat label={t.arrive} value={time(arrival)} />}
      </View>
      {route.profile && <ProfileChart profile={route.profile} at={along} onScrub={onScrub} />}
      {found ? (
        <>
          <Text style={s.body}>
            {`${t.nextWater}: ${water ? ahead(water) : t.noWaterAhead}`}
            {water && !isReliable(water, waterChecks(), dayKey(now)) ? ` (${t.unverified})` : ''}
          </Text>
          <Text style={s.body}>{`${t.nextStop}: ${stop ? ahead(stop) : t.ahead(t.endOfRoute, t.km(total - along))}`}</Text>
        </>
      ) : <Notice danger>{t.noPlaces}</Notice>}
      {where ? (
        <Text selectable style={s.caption}>{`${t.position}: ${formatLatLng(where)}\n${t.grid}: ${formatItm(where)}`}</Text>
      ) : <Text style={s.caption}>{t.waitingGps}</Text>}
      <View style={s.row}>
        <Button label={`${t.saver}: ${prefs.batterySaver ? t.on : t.off}`} onPress={onSaver} />
        <Button label={t.stop} kind="danger" onPress={onStop} />
      </View>
    </>
  );
}
