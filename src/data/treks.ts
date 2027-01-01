import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { packTreks, unpackTreks } from '../core/bundle';
import { readGpx } from '../core/gpx';
import { cleanChecks, type Check, type Checks, type WaterState } from '../core/places';
import { trekFromGpx, trekToGpx, type Trek } from '../core/trek';
import { dayKey } from '../core/weather';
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

const safeName = (name: string) => name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'pillar-of-fire';

async function shareFile(file: File, mimeType: string, UTI: string): Promise<void> {
  await Sharing.shareAsync(file.uri, { mimeType, UTI });
}

export async function shareGpx(name: string, gpx: string): Promise<void> {
  const file = new File(Paths.cache, `${safeName(name)}.gpx`);
  file.writeSync(gpx);
  await shareFile(file, 'application/gpx+xml', 'com.topografix.gpx');
}

export async function shareBundle(name: string, treks: Trek[]): Promise<void> {
  const file = new File(Paths.cache, `${safeName(name)}.trek.zip`);
  file.writeSync(packTreks(treks));
  await shareFile(file, 'application/zip', 'public.zip-archive');
}

/**
 * Asks for a GPX or .trek.zip file and reads it without saving, so it can be looked at first.
 * Null when you cancel; throws on a file that can't be read.
 */
export async function pickTreks(): Promise<Trek[] | null> {
  const picked = await File.pickFileAsync({});
  if (picked.canceled) return null;
  const file = picked.result;
  if (file.name.toLowerCase().endsWith('.zip')) {
    const treks = unpackTreks(await file.bytes()).map((t) => ({ ...t, id: newId() }));
    if (!treks.length) throw new Error('no-treks');
    return treks;
  }
  const gpx = readGpx(await file.text());
  const trek = trekFromGpx(gpx, newId(), Date.now(), file.name.replace(/\.gpx$/i, ''));
  const pins = gpx.waypoints.map((w) => ({ id: newId(), point: w.point, kind: 'trailhead' as const, text: w.name }));
  return [{ ...trek, pins }];
}

export const waterChecks = (): Checks => cleanChecks(load<Record<string, string | Check>>('water-checks'));

export function setWaterCheck(id: string, state: WaterState | null): Checks {
  const next = { ...waterChecks() };
  if (state) next[id] = { day: dayKey(new Date()), state };
  else delete next[id];
  save('water-checks', next);
  return next;
}
