import valhalla from '../../modules/valhalla';
import { difficultyStats, type Difficulty } from '../core/difficulty';
import type { Profile } from '../core/elevation';
import { wayTypes, type Way } from '../core/waytypes';
import { decodePolyline6, lineLength, sampleLine, type LngLat } from '../core/geo';
import { installedPack, packDir, packFile } from './pack';

export class NoRouteError extends Error {}
export class NoRouterError extends Error {}

const PUBLIC_ROUTER = 'https://valhalla1.openstreetmap.de';
let openedFor: string | null = null;
let opening: Promise<void> = Promise.resolve();

/** Opens the on-phone router for the installed pack. False when there is none to open. */
async function openLocal(): Promise<boolean> {
  const pack = installedPack();
  if (!pack || !valhalla) return false;
  const router = valhalla;
  const attempt = opening.catch(() => {}).then(async () => {
    if (openedFor === pack.built) return;
    openedFor = null;
    await router.open(packFile('routing.tar').uri, packDir('elevation').uri);
    openedFor = pack.built;
  });
  opening = attempt;
  await attempt;
  return true;
}

const toLocation = ([lon, lat]: LngLat) => ({ lat, lon });

export function routeRequest(from: LngLat, to: LngLat, maxDifficulty: number): string {
  return JSON.stringify({
    locations: [toLocation(from), toLocation(to)],
    costing: 'pedestrian',
    // The router's default walking mode penalises rated trails so heavily that it sends you round
    // by road. "shortest" takes the trail; the difficulty limit still applies.
    costing_options: { pedestrian: { shortest: true, max_hiking_difficulty: maxDifficulty } },
    directions_type: 'none',
  });
}

export function parseRoute(text: string): LngLat[] {
  const answer = JSON.parse(text);
  const legs = answer?.trip?.legs as { shape: string }[] | undefined;
  if (!legs?.length) throw new NoRouteError(answer?.error ?? answer?.message ?? 'no route');
  const line = legs.flatMap((leg, i) => decodePolyline6(leg.shape).slice(i ? 1 : 0));
  if (line.length < 2) throw new NoRouteError('empty route');
  return line;
}

/** A trail route between two points: on the phone when the pack is installed, online otherwise. */
export async function routeBetween(from: LngLat, to: LngLat, maxDifficulty: number): Promise<LngLat[]> {
  const request = routeRequest(from, to, maxDifficulty);
  if (await openLocal()) return parseRoute(await valhalla!.route(request));
  let text: string;
  try {
    const r = await fetch(`${PUBLIC_ROUTER}/route`, {
      method: 'POST', body: request, headers: { 'Content-Type': 'application/json' },
    });
    text = await r.text();
  } catch {
    throw new NoRouterError();
  }
  return parseRoute(text);
}

/** Heights every 30 m along a line, or null when they aren't available for the whole line. */
export async function profileOf(line: LngLat[]): Promise<Profile | null> {
  if (line.length < 2 || !(await openLocal())) return null;
  const { points, at } = sampleLine(line, 30);
  const answer = JSON.parse(await valhalla!.height(JSON.stringify({ shape: points.map(toLocation) })));
  const height = answer?.height as (number | null)[] | undefined;
  if (!height || height.length !== points.length || height.some((h) => h === null)) return null;
  return { at, height: height as number[] };
}

/** The height at one point, or null without the offline map. */
export async function heightOf(point: LngLat): Promise<number | null> {
  if (!(await openLocal())) return null;
  const answer = JSON.parse(await valhalla!.height(JSON.stringify({ shape: [toLocation(point)] })));
  return answer?.height?.[0] ?? null;
}

export type Analysis = { difficulty: Difficulty | 'none'; ways: Way[] };

/** Trail grade and ground underfoot along a line. Null offline without a pack. */
export async function analyse(line: LngLat[]): Promise<Analysis | null> {
  if (line.length < 2 || !(await openLocal())) return null;
  const answer = JSON.parse(await valhalla!.traceAttributes(JSON.stringify({
    shape: line.map(toLocation),
    costing: 'pedestrian',
    costing_options: { pedestrian: { max_hiking_difficulty: 6 } },
    shape_match: 'map_snap',
    filters: { attributes: ['edge.length', 'edge.sac_scale', 'edge.surface', 'edge.use'], action: 'include' },
  })));
  if (!answer?.edges) throw new Error(answer?.error ?? answer?.message ?? 'no match');
  return { difficulty: difficultyStats(answer) ?? 'none', ways: wayTypes(answer.edges, lineLength(line)) };
}
