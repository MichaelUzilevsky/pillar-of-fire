import { useMemo } from 'react';
import { daylight } from '../src/core/daylight';
import { cumulative, lineLength } from '../src/core/geo';
import { arrivalState, nextWaypoint } from '../src/core/hike';
import { ALARM_ACCURACY_M, remaining, wayBack } from '../src/core/navigate';
import { isReliable, mayHaveWater, nextAhead, placesAlong, sourceHere, type Place } from '../src/core/places';
import type { Prefs } from '../src/core/prefs';
import { sliceProfile, todayEnd } from '../src/core/stages';
import { dayKey } from '../src/core/weather';
import { REACH_M, zonesChecked, type Live, type Route } from '../src/data/session';
import { waterChecks } from '../src/data/treks';
import { t } from '../src/i18n';
import { placeName } from '../src/i18n/format';

export type Hike = Live & { route: Route };

/** The figures a walker needs now, shared by every navigation screen. */
export function useHikeFacts(hike: Hike, prefs: Prefs, places: Place[] | null | undefined) {
  const { route, session, last } = hike;
  const along = session.nav.along;
  const found = useMemo(() => (places ? placesAlong(route.line, places, REACH_M) : null), [places, route.line]);
  const total = useMemo(() => lineLength(route.line), [route.line]);
  // On a trek of several days, distance, arrival and dark warning are about today's end.
  const today = todayEnd(route.dayEnds, along, total);
  const left = route.profile && today > along
    ? remaining(sliceProfile(route.profile, along, today), along, prefs.walker) : null;
  const now = new Date();
  const arrival = left && new Date(now.getTime() + left.minutes * 60_000);
  const sunset = last ? daylight(now, last.point).sunset : null;
  const margin = arrival && sunset ? (sunset.getTime() - arrival.getTime()) / 60_000 : null;
  const water = found && nextAhead(found, along, (p) => mayHaveWater(p, waterChecks(), dayKey(now), prefs.springTrustDays));
  const camp = found && nextAhead(found, along, (p) => p.class === 'camp_site' || p.class === 'shelter');
  const point = camp && camp.along < today
    ? `${placeName(camp) || t.campPoint} · ${t.km(camp.along - along)}`
    : `${today < total ? t.campPoint : t.endPoint} · ${t.km(Math.max(0, today - along))}`;
  const cum = useMemo(() => cumulative(route.line), [route.line]);
  const next = nextWaypoint(route.line, cum, route.points ?? [], along);
  return {
    paused: session.pausedAt !== undefined,
    /** The next of your own waypoints, or, once only the last is left, the camp or end of today. */
    headline: next && next.number < next.of ? `${t.nextStop(next.number, next.of)} · ${t.km(next.metres)}` : point,
    arrivalState: arrivalState(margin, prefs.sunsetBufferMin),
    margin,
    along,
    found,
    water,
    logTarget: (found && sourceHere(found, along)) ?? water,
    zonesChecked: zonesChecked(last?.point ?? null),
    sure: !!water && isReliable(water, waterChecks(), dayKey(now), prefs.springTrustDays),
    waterText: water ? `${placeName(water) || t.kinds[water.class]} · ${t.km(water.along - along)}` : t.noWaterAhead,
    point,
    toGo: Math.max(0, today - along),
    left,
    arrival,
    sunset,
    late: margin !== null && margin < prefs.sunsetBufferMin,
    offMetres: session.nav.offRoute && last ? wayBack(route.line, last.point).metres : null,
    accuracy: last ? Math.round(last.accuracy) : null,
    weak: !!last && last.accuracy >= ALARM_ACCURACY_M,
  };
}

export type Facts = ReturnType<typeof useHikeFacts>;
