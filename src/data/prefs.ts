import { cleanPrefs, type Prefs } from '../core/prefs';
import type { Walker } from '../core/walktime';
import { load, save } from './db';

export function loadPrefs(): Prefs {
  const stored = load<Partial<Prefs>>('prefs');
  // Earlier versions kept only the learned walking speed.
  return cleanPrefs(stored ?? { walker: load<Walker>('walker') ?? undefined });
}

export const savePrefs = (prefs: Prefs): void => save('prefs', prefs);
