import { lineLength, type LngLat } from '../src/core/geo';
import { load, save } from '../src/data/db';
import { installedPack, packPlaces, warningAreas } from '../src/data/pack';
import { profileOf, routeBetween } from '../src/data/router';
import type { Trek } from '../src/core/trek';

const key = (trek: Trek, line: LngLat[]) => `${installedPack()?.built}:${Math.round(lineLength(line))}`;

/** True only while the same route was checked against the same installed map. */
export const isVerified = (trek: Trek, line: LngLat[]) =>
  !!installedPack() && load<string>(`offline:${trek.id}`) === key(trek, line);

/**
 * Four checks in order: map, terrain, router, and the lists used on the trail. Resolves with the
 * number that passed; 4 means the trek is verified. Reads the phone only.
 */
export async function verifyOffline(trek: Trek, line: LngLat[], outside: boolean, onStep: (passed: number) => void): Promise<number> {
  const steps = [
    async () => !!installedPack() && !outside,
    async () => !!(await profileOf(line)),
    async () => (await routeBetween(line[0], line[Math.min(line.length - 1, 20)], 6)).length > 1,
    async () => !!(await packPlaces()) && !!(await warningAreas()),
  ];
  let passed = 0;
  for (const step of steps) {
    try {
      if (!(await step())) break;
    } catch (e) {
      console.warn('offline check', e);
      break;
    }
    onStep(++passed);
  }
  if (passed === steps.length) save(`offline:${trek.id}`, key(trek, line));
  return passed;
}
