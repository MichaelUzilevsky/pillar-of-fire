import { useEffect, useState } from 'react';
import { levelOf, type Level } from '../src/core/difficulty';
import { climbStats } from '../src/core/elevation';
import type { LngLat } from '../src/core/geo';
import type { Trek } from '../src/core/trek';
import { load, save } from '../src/data/db';
import { installedPack } from '../src/data/pack';
import { analyse, profileOf } from '../src/data/router';

/** What a trek card shows beyond the line itself. Null where it could not be worked out. */
export type TrekFacts = { climb: number | null; level: Level | 'unmapped' | null };

type Saved = TrekFacts & { key: string };

/** Worked out once per trek and map, then read back, so a long list opens quickly. */
export function useTrekFacts(trek: Trek, line: LngLat[]): TrekFacts | undefined {
  const key = `${trek.updated}:${installedPack()?.built}`;
  const [facts, setFacts] = useState<TrekFacts | undefined>(() => {
    const saved = load<Saved>(`facts:${trek.id}`);
    return saved?.key === key ? saved : undefined;
  });
  useEffect(() => {
    if (facts) return;
    let live = true;
    const unchecked = (e: unknown) => {
      console.warn('trek facts', e);
      return null;
    };
    Promise.all([profileOf(line).catch(unchecked), analyse(line).catch(unchecked)]).then(([profile, analysis]) => {
      const next: TrekFacts = {
        climb: profile ? climbStats(profile).climb : null,
        level: !analysis ? null : analysis.difficulty === 'none' ? 'unmapped' : levelOf(analysis.difficulty.hardest),
      };
      // A failed check is tried again next time.
      if (next.climb !== null && next.level !== null) save(`facts:${trek.id}`, { ...next, key });
      if (live) setFacts(next);
    });
    return () => {
      live = false;
    };
  }, [facts, key, line, trek.id]);
  return facts;
}
