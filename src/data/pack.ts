import { Directory, File, Paths } from 'expo-file-system';
import device from '../../modules/device';
import type { Areas } from '../core/hazards';
import type { Place, PlaceClass } from '../core/places';

export type PackErrorKind = 'address' | 'network' | 'damaged' | 'space' | 'format';
export class PackError extends Error {
  constructor(readonly kind: PackErrorKind, detail = '') {
    super(`${kind} ${detail}`.trim());
  }
}

type PackFile = { path: string; asset: string; size: number; sha256: string };
export type Manifest = { format: number; built: string; bbox: [number, number, number, number]; files: PackFile[] };
export type Progress = { phase: 'downloading' | 'checking'; fraction: number };

const FORMAT = 1;
// Never store these paths: iOS moves the app's folder on every reinstall.
const live = () => new Directory(Paths.document, 'pack');
const incoming = () => new Directory(Paths.document, 'pack-new');

function readManifest(dir: Directory): Manifest | null {
  const file = new File(dir, 'manifest.json');
  if (!file.exists) return null;
  try {
    return JSON.parse(file.textSync()) as Manifest;
  } catch {
    return null;
  }
}

/** The installed pack, or null. Also finishes an install that was cut off at the very last step. */
export function installedPack(): Manifest | null {
  const current = readManifest(live());
  if (current) return current;
  if (readManifest(incoming())) {
    if (live().exists) live().delete();
    incoming().rename('pack');
    return readManifest(live());
  }
  return null;
}

export const packFile = (path: string) => new File(live(), ...path.split('/'));
export const packDir = (path: string) => new Directory(live(), ...path.split('/'));

const safePath = (p: string) => /^[\w.-]+(\/[\w.-]+)*$/.test(p) && !p.split('/').some((s) => /^\.+$/.test(s));

/** The address without a trailing slash, or null if it isn't a web address. */
export function cleanAddress(address: string): string | null {
  const a = address.trim().replace(/\/manifest\.json$/, '').replace(/\/+$/, '');
  return /^https?:\/\/[^/\s]+/.test(a) ? a : null;
}

async function unpackFonts(dir: Directory): Promise<void> {
  const source = new File(dir, 'fonts.json');
  const fonts = JSON.parse(await source.text()) as Record<string, Record<string, string>>;
  for (const [font, ranges] of Object.entries(fonts)) {
    const folder = new Directory(dir, 'fonts', font);
    folder.create({ intermediates: true });
    for (const [range, data] of Object.entries(ranges)) {
      await new File(folder, `${range}.pbf`).write(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
    }
  }
}

/**
 * Downloads a pack beside the installed one, checks every file, then swaps them. The old map
 * keeps working until the new one is complete, and files already verified aren't fetched again.
 */
export async function installPack(address: string, onProgress: (p: Progress) => void): Promise<Manifest> {
  const base = cleanAddress(address);
  if (!base) throw new PackError('address');

  let manifest: Manifest;
  try {
    const r = await fetch(`${base}/manifest.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    manifest = (await r.json()) as Manifest;
  } catch (e) {
    throw new PackError('network', String(e));
  }
  if (manifest.format !== FORMAT || !manifest.files.every((f) => safePath(f.path) && safePath(f.asset))) {
    throw new PackError('format');
  }

  const dir = incoming();
  dir.create({ intermediates: true, idempotent: true });
  device?.skipBackup(dir.uri);
  const matches = async (file: File, want: PackFile) =>
    file.exists && file.size === want.size && (await file.digest('SHA-256')) === want.sha256;

  const total = manifest.files.reduce((sum, f) => sum + f.size, 0);
  const todo: PackFile[] = [];
  for (const f of manifest.files) {
    onProgress({ phase: 'checking', fraction: 0 });
    if (!(await matches(new File(dir, ...f.path.split('/')), f))) todo.push(f);
  }
  const needed = todo.reduce((sum, f) => sum + f.size, 0);
  if (Paths.availableDiskSpace < needed + 200e6) throw new PackError('space');

  let done = total - needed;
  for (const f of todo) {
    const target = new File(dir, ...f.path.split('/'));
    target.parentDirectory.create({ intermediates: true, idempotent: true });
    try {
      await File.downloadFileAsync(`${base}/${f.asset}`, target, {
        idempotent: true,
        onProgress: ({ bytesWritten }) =>
          onProgress({ phase: 'downloading', fraction: Math.min(1, (done + bytesWritten) / total) }),
      });
    } catch (e) {
      throw new PackError('network', String(e));
    }
    if (!(await matches(target, f))) {
      if (target.exists) target.delete();
      throw new PackError('damaged', f.path);
    }
    done += f.size;
    onProgress({ phase: 'downloading', fraction: done / total });
  }

  onProgress({ phase: 'checking', fraction: 1 });
  await unpackFonts(dir);
  // Written last: its presence means the pack is complete.
  await new File(dir, 'manifest.json').write(JSON.stringify(manifest));
  if (live().exists) live().delete();
  incoming().rename('pack');
  return manifest;
}

let areas: { built: string; data: Areas } | null = null;

/** Firing zones, military areas, minefields and reserves. Null when no pack is installed. */
export async function warningAreas(): Promise<Areas | null> {
  const pack = installedPack();
  if (!pack) return null;
  if (areas?.built !== pack.built) {
    areas = { built: pack.built, data: JSON.parse(await packFile('areas.geojson').text()) as Areas };
  }
  return areas.data;
}

let places: { built: string; data: Place[] } | null = null;

type PlaceFeature = { geometry: { coordinates: [number, number] }; properties: Omit<Place, 'id' | 'point'> & { class: PlaceClass } };

export type SearchEntry = { name: string; name_en?: string; point: [number, number] };

/** Towns, peaks and trails by name. Empty when no pack is installed or it predates this list. */
export async function packSearch(): Promise<SearchEntry[]> {
  if (!installedPack() || !packFile('search.json').exists) return [];
  return JSON.parse(await packFile('search.json').text()) as SearchEntry[];
}

/** Water, campsites and the like. Null when no pack is installed, or it predates this list. */
export async function packPlaces(): Promise<Place[] | null> {
  const pack = installedPack();
  if (!pack || !packFile('pois.geojson').exists) return null;
  if (places?.built !== pack.built) {
    const file = JSON.parse(await packFile('pois.geojson').text()) as { features: PlaceFeature[] };
    places = {
      built: pack.built,
      data: file.features.map(({ geometry, properties }) => ({
        ...properties,
        point: geometry.coordinates,
        // From the position, not a counter, so your water checks still match after a map update.
        id: `${properties.class}:${geometry.coordinates.map((c) => c.toFixed(5)).join(',')}`,
      })),
    };
  }
  return places.data;
}
