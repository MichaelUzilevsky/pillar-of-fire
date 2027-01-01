import { Directory, File, Paths } from 'expo-file-system';
import { readGpx } from '../core/gpx';
import type { Checks } from '../core/places';
import { trekFromGpx, trekToGpx, type Trek } from '../core/trek';
import { load, save } from './db';

export const newId = () => `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

export const emptyTrek = (): Trek => ({
  id: newId(), name: '', created: Date.now(), updated: Date.now(), startDate: null, stops: [], points: [], segments: [],
});

/** The trek on the map now, saved or not. */
export function currentTrek(): Trek {
  const stored = load<Partial<Trek>>('plan');
  return { ...emptyTrek(), ...stored };
}

export const savedTreks = (): Trek[] => load<Trek[]>('treks') ?? [];

// A copy of each saved trek as a file you can reach from the Files app, included in phone backups.
const backupFile = (id: string) => new File(Paths.document, 'treks', `${id}.gpx`);

function backUp(trek: Trek): void {
  new Directory(Paths.document, 'treks').create({ intermediates: true, idempotent: true });
  backupFile(trek.id).writeSync(trekToGpx(trek));
}

/** Keeps the map's trek, and updates the saved copy if it has one. */
export function keepCurrent(trek: Trek): void {
  save('plan', trek);
  const stored = savedTreks().find((t) => t.id === trek.id);
  // Opening a trek isn't a change, and shouldn't move it to the top of the list. A saved route is
  // never replaced by no route: undoing back to the first point keeps the last saved line.
  if (stored && trek.segments.length && JSON.stringify(stored) !== JSON.stringify(trek)) saveTrek(trek);
}

export function saveTrek(trek: Trek): void {
  const kept = { ...trek, updated: Date.now() };
  save('treks', [kept, ...savedTreks().filter((t) => t.id !== trek.id)]);
  backUp(kept);
}

export function deleteTrek(id: string): void {
  save('treks', savedTreks().filter((t) => t.id !== id));
  const file = backupFile(id);
  if (file.exists) file.delete();
}

/** Asks for a GPX file and saves it as a trek. Null when you cancel; throws on an unreadable file. */
export async function importGpx(): Promise<Trek | null> {
  const picked = await File.pickFileAsync({});
  if (picked.canceled) return null;
  const file = picked.result;
  const trek = trekFromGpx(readGpx(await file.text()), newId(), Date.now(), file.name.replace(/\.gpx$/i, ''));
  saveTrek(trek);
  return trek;
}

export const waterChecks = (): Checks => load<Checks>('water-checks') ?? {};

export function setWaterCheck(id: string, day: string | null): Checks {
  const next = { ...waterChecks() };
  if (day) next[id] = day;
  else delete next[id];
  save('water-checks', next);
  return next;
}
