import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Difficulty } from '../src/core/difficulty';
import type { Profile } from '../src/core/elevation';
import { findCrossings, type Crossing } from '../src/core/hazards';
import { lineLength } from '../src/core/geo';
import { placesAlong, type Found, type Place } from '../src/core/places';
import type { Prefs } from '../src/core/prefs';
import { splitDays } from '../src/core/stages';
import { trekLine, type Trek } from '../src/core/trek';
import { installedPack, packPlaces, warningAreas } from '../src/data/pack';
import { difficultyOf, profileOf } from '../src/data/router';
import { currentTrek, keepCurrent } from '../src/data/treks';

/** How far to the side of the route a spring or campsite still counts as on it. */
export const REACH_M = 300;

/** Water and campsites in the pack. `undefined` while loading, null when the pack has none. */
export function usePlaces(built: string | undefined, onError: (e: unknown) => void): Place[] | null | undefined {
  const [places, setPlaces] = useState<Place[] | null>();
  useEffect(() => {
    packPlaces().then(setPlaces).catch((e) => {
      setPlaces(null);
      onError(e);
    });
  }, [built, onError]);
  return places;
}

/** The trek on the map and everything worked out from its line. */
export function usePlan(built: string | undefined, prefs: Prefs, onError: (e: unknown) => void) {
  const [trek, setTrek] = useState<Trek>(currentTrek);
  /** `undefined` while being worked out; null when it can't be. */
  const [profile, setProfile] = useState<Profile | null>();
  const [difficulty, setDifficulty] = useState<Difficulty | 'none' | null>();
  const [crossings, setCrossings] = useState<Crossing[] | null>(null);
  const places = usePlaces(built, onError);

  const line = useMemo(() => trekLine(trek), [trek.segments]);

  useEffect(() => keepCurrent(trek), [trek]);

  useEffect(() => {
    setProfile(undefined);
    setDifficulty(undefined);
    setCrossings(null);
    if (line.length < 2) return;
    let stale = false;
    const show = <T,>(set: (value: T) => void) => (value: T) => {
      if (!stale) set(value);
    };
    profileOf(line).then(show(setProfile)).catch((e) => {
      show(setProfile)(null);
      onError(e);
    });
    // Freehand legs often match no trail, so this can fail without anything being wrong.
    difficultyOf(line).then(show(setDifficulty)).catch((e) => {
      console.warn('difficulty', e);
      show(setDifficulty)(null);
    });
    warningAreas().then((a) => show(setCrossings)(a ? findCrossings(line, a) : null)).catch(onError);
    return () => {
      stale = true;
    };
  }, [line, built, onError]);

  const outside = useMemo(() => {
    const bbox = installedPack()?.bbox;
    return !!bbox && line.some(([x, y]) => x < bbox[0] || y < bbox[1] || x > bbox[2] || y > bbox[3]);
  }, [line, built]);

  const found = useMemo<Found[] | null>(() => (places ? placesAlong(line, places, REACH_M) : null), [places, line]);
  const days = useMemo(() => {
    if (!profile) return [];
    // The automatic split aims for campsites; a night you chose may also be at a shelter.
    const camps = found?.filter((p) => p.class === 'camp_site' || (trek.stops.length > 0 && p.class === 'shelter')) ?? [];
    return splitDays(profile, prefs.walker, { km: prefs.dayKm, climb: prefs.dayClimb }, camps, trek.stops);
  }, [profile, found, prefs, trek.stops]);

  /**
   * Changes the route, unless another trek was opened or the route changed since `asked` was read.
   * Edits only happen at the far end, so chosen overnight stops stay where they were if still on it.
   */
  const redraw = useCallback((asked: Trek, plan: Pick<Trek, 'points' | 'segments'>) => setTrek((old) => {
    if (old.id !== asked.id || old.segments !== asked.segments) return old;
    const length = lineLength(trekLine(plan));
    return { ...old, ...plan, stops: old.stops.filter((stop) => stop < length) };
  }), []);

  return { trek, setTrek, redraw, line, profile, difficulty, crossings, outside, places, found, days };
}
