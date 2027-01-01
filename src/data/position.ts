import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import type { LngLat } from '../core/geo';
import { steady, turn, type Steady } from '../core/position';

export type MyPosition = { point: LngLat; accuracy: number; heading: number | null };

const MIN_TURN_DEG = 3; // smaller compass changes aren't worth redrawing the map for

/** The steadied position and compass direction while the map is open. Null until there is a fix. */
export function useMyPosition(allowed: boolean, onError: (e: unknown) => void): MyPosition | null {
  const [place, setPlace] = useState<{ point: LngLat; accuracy: number } | null>(null);
  const [heading, setHeading] = useState<number | null>(null);

  useEffect(() => {
    if (!allowed) return;
    let stopped = false;
    let state: Steady | null = null;
    let eased: number | null = null;
    const watches: Location.LocationSubscription[] = [];
    const keep = (watch: Location.LocationSubscription) => (stopped ? watch.remove() : void watches.push(watch));

    Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 1 }, ({ coords, timestamp }) => {
      state = steady(state, {
        point: [coords.longitude, coords.latitude],
        accuracy: coords.accuracy ?? 999,
        time: timestamp,
        speed: coords.speed ?? 0,
      });
      setPlace({ point: state.point, accuracy: Math.sqrt(state.variance) });
    }).then(keep, onError);

    Location.watchHeadingAsync(({ trueHeading, magHeading }) => {
      eased = turn(eased, trueHeading >= 0 ? trueHeading : magHeading);
      const next = eased;
      setHeading((shown) => (shown !== null && Math.abs(((next - shown + 540) % 360) - 180) < MIN_TURN_DEG ? shown : next));
    }).then(keep, onError);

    return () => {
      stopped = true;
      watches.forEach((watch) => watch.remove());
    };
  }, [allowed, onError]);

  return place && { ...place, heading };
}
