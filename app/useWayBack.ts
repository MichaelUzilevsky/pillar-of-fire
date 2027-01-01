import { useEffect, useState } from 'react';
import { distance, type LngLat } from '../src/core/geo';
import { reachesPosition, wayBack } from '../src/core/navigate';
import { routeBetween } from '../src/data/router';
import type { Hike } from './useHikeFacts';

const MOVED_M = 50;

export type WayBack = { line: LngLat[]; trail: boolean };

/** While off the route, a trail path back to it; a straight line, marked as such, when none is found. */
export function useWayBack(hike: Hike | null, maxDifficulty: number): WayBack | null {
  const from = hike?.session.nav.offRoute ? hike.last?.point ?? null : null;
  const [back, setBack] = useState<(WayBack & { from: LngLat }) | null>(null);

  useEffect(() => {
    if (!from) return setBack(null);
    if (back && distance(back.from, from) < MOVED_M) return;
    const { to } = wayBack(hike!.route.line, from);
    setBack({ from, line: [from, to], trail: false });
    routeBetween(from, to, maxDifficulty)
      // A newer position may have replaced this request while the router was working.
      .then((line) => {
        // A gap before the first trail would be drawn as trail: keep the straight line and its notice.
        if (!reachesPosition(from, line)) return;
        setBack((now) => (now?.from === from ? { from, line: [from, ...line], trail: true } : now));
      })
      .catch((e) => console.warn('way back', e));
  }, [from, maxDifficulty]);

  return back;
}
