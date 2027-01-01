import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addLeg, insertAlong, insertInto, movePoint, removePoint, reorderPoint, undoLeg } from '../src/core/edit';
import type { Profile } from '../src/core/elevation';
import { lineLength, type LngLat } from '../src/core/geo';
import { findCrossings, type Crossing } from '../src/core/hazards';
import { placesAlong, type Found, type Place } from '../src/core/places';
import type { Prefs } from '../src/core/prefs';
import { findSpurs } from '../src/core/spurs';
import { splitDays } from '../src/core/stages';
import { canUndo, trekLine, type Plan, type Trek } from '../src/core/trek';
import { installedPack, packPlaces, warningAreas } from '../src/data/pack';
import { analyse, NoRouteError, NoRouterError, profileOf, routeBetween, type Analysis } from '../src/data/router';
import { REACH_M } from '../src/data/session';
import { currentTrek, keepCurrent, savedTreks, saveTrek } from '../src/data/treks';
import { t } from '../src/i18n';

/** Water and campsites in the pack. `undefined` while loading, null when the pack has none. */
function usePlaces(built: string | undefined, onError: (e: unknown) => void): Place[] | null | undefined {
  const [places, setPlaces] = useState<Place[] | null>();
  useEffect(() => {
    packPlaces().then(setPlaces).catch((e) => {
      setPlaces(null);
      onError(e);
    });
  }, [built, onError]);
  return places;
}

const snapshot = ({ points, segments, off, stops }: Trek): Plan => ({ points, segments, off, stops });

/** The trek on the map, the ways to edit it, and everything worked out from its line. */
export function usePlan(built: string | undefined, prefs: Prefs, onError: (e: unknown) => void) {
  const [trek, setTrek] = useState<Trek>(currentTrek);
  /** `undefined` while being worked out; null when it can't be. */
  const [profile, setProfile] = useState<Profile | null>();
  const [analysis, setAnalysis] = useState<Analysis | null>();
  const [crossings, setCrossings] = useState<Crossing[] | null>(null);
  const [past, setPast] = useState<Plan[]>([]);
  const [future, setFuture] = useState<Plan[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const places = usePlaces(built, onError);
  /** The trek as it is now, for work that finishes after the screen has moved on. */
  const latest = useRef(trek);
  latest.current = trek;

  const line = useMemo(() => trekLine(trek), [trek.segments]);

  useEffect(() => keepCurrent(trek), [trek]);

  useEffect(() => {
    setProfile(undefined);
    setAnalysis(undefined);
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
    analyse(line).then(show(setAnalysis)).catch((e) => {
      console.warn('analyse', e);
      show(setAnalysis)(null);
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

  const spurs = useMemo(() => findSpurs(line), [line]);

  /** Shows another trek. Its history is its own, so undo starts empty. */
  const open = useCallback((next: Trek) => {
    const old = latest.current;
    // A drawn route that was never saved is kept in the list, not thrown away.
    if (old.id !== next.id && old.segments.length && !savedTreks().some((x) => x.id === old.id)) saveTrek(old);
    latest.current = next;
    setTrek(next);
    setPast([]);
    setFuture([]);
    setMessage(null);
  }, []);

  const apply = (asked: Trek, plan: Plan) => {
    setTrek((old) => {
      // Dropped if another trek was opened or the route changed while this one was being worked out.
      if (old.id !== asked.id || old.segments !== asked.segments) return old;
      const length = lineLength(trekLine(plan));
      return { ...old, ...plan, stops: (plan.stops ?? old.stops).filter((stop) => stop < length) };
    });
  };

  /** Applies an edit and remembers what came before it. Says why when the router can't. */
  const edit = async (change: (plan: Plan) => Plan | Promise<Plan>) => {
    if (busy) return;
    const asked = trek;
    setMessage(null);
    setBusy(true);
    try {
      const next = await change(asked);
      // Dropped if another trek was opened or the route changed while this one was being worked out.
      if (latest.current.id !== asked.id || latest.current.segments !== asked.segments) return;
      setPast((p) => [...p, snapshot(asked)]);
      setFuture([]);
      apply(asked, next);
    } catch (e) {
      if (e instanceof NoRouteError) setMessage(t.noRoute);
      else if (e instanceof NoRouterError) setMessage(t.noRouter);
      else onError(e);
    } finally {
      setBusy(false);
    }
  };

  const trail = (from: LngLat, to: LngLat) => routeBetween(from, to, prefs.maxDifficulty);

  const add = (to: LngLat, snap: boolean) => edit(async (plan) => {
    const from = plan.points.at(-1);
    if (!from) return { points: [to], segments: [], off: [] };
    if (!snap) return addLeg(plan, to, [from, to], true);
    let segment = await trail(from, to);
    // The first point moves onto the trail. Later ones are joined up, so the route has no gaps.
    const points = plan.points.length === 1 ? [segment[0]] : plan.points;
    if (plan.points.length > 1) segment = [from, ...segment];
    return addLeg({ ...plan, points }, segment[segment.length - 1], segment, false);
  });

  const move = (index: number, to: LngLat) => edit((plan) => movePoint(plan, index, to, trail));

  const insert = (to: LngLat) => edit((plan) => insertAlong(plan, to, trail));
  const bend = (legIndex: number, to: LngLat) => edit((plan) => insertInto(plan, legIndex, to, trail));
  const remove = (index: number) => edit((plan) => removePoint(plan, index, trail));
  const reorder = (from: number, to: number) => edit((plan) => reorderPoint(plan, from, to, trail));
  const clear = () => edit(() => ({ points: [], segments: [], off: [], stops: [] }));

  const current = snapshot(trek);
  const undo = () => {
    const before = past.at(-1);
    setMessage(null);
    if (!before && !canUndo(trek)) return;
    setFuture((f) => [...f, current]);
    setPast((p) => p.slice(0, -1));
    apply(trek, before ?? undoLeg(trek));
  };
  const redo = () => {
    const next = future.at(-1);
    if (!next) return;
    setPast((p) => [...p, current]);
    setFuture((f) => f.slice(0, -1));
    apply(trek, next);
  };

  return {
    trek, setTrek, open, edit, add, insert, bend, move, remove, reorder, clear, undo, redo, trail, busy, message, setMessage,
    canUndo: past.length > 0 || canUndo(trek), canRedo: future.length > 0,
    line, profile, analysis, spurs, crossings, outside, places, found, days,
  };
}

export type PlanState = ReturnType<typeof usePlan>;
