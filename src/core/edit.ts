import { cumulative, distance, lineLength, snapToLine, type LngLat } from './geo';
import { trekLine, type Plan } from './trek';

const flags = (plan: Plan) => plan.segments.map((_, i) => !!plan.off?.[i]);

export function addLeg(plan: Plan, to: LngLat, segment: LngLat[], offTrail: boolean): Plan {
  return { points: [...plan.points, to], segments: [...plan.segments, segment], off: [...flags(plan), offTrail] };
}

export function undoLeg(plan: Plan): Plan {
  if (plan.points.length <= 1) return { points: [], segments: [], off: [] };
  return { points: plan.points.slice(0, -1), segments: plan.segments.slice(0, -1), off: flags(plan).slice(0, -1) };
}

const flip = (segments: LngLat[][]) => [...segments].reverse().map((s) => [...s].reverse());

export function reverse(plan: Plan): Plan {
  const length = lineLength(trekLine(plan));
  const stops = (plan.stops ?? []).map((s) => length - s).filter((s) => s > 0).sort((a, b) => a - b);
  return { points: [...plan.points].reverse(), segments: flip(plan.segments), off: flags(plan).reverse(), stops };
}

/** There and back the same way. */
export function outAndBack(plan: Plan): Plan {
  if (!plan.segments.length) return plan;
  const back = reverse(plan);
  return {
    points: [...plan.points, ...back.points.slice(1)],
    segments: [...plan.segments, ...back.segments],
    off: [...flags(plan), ...back.off!],
    stops: plan.stops,
  };
}

/** True when the route already ends where it starts, so there is nothing to close. */
export function isLoop(plan: Plan): boolean {
  const line = trekLine(plan);
  return line.length > 1 && distance(line[0], line[line.length - 1]) < 30;
}

export type Router = (from: LngLat, to: LngLat) => Promise<LngLat[]>;

/**
 * Moves one waypoint and redraws only the legs that touch it. A hand-drawn leg stays a straight
 * line; a trail leg goes back to the router, and fails as a whole if the router finds nothing.
 */
export async function movePoint(plan: Plan, index: number, to: LngLat, route: Router): Promise<Plan> {
  const points = plan.points.map((p, i) => (i === index ? to : p));
  const off = flags(plan);
  const segments = await Promise.all(plan.segments.map(async (segment, i) => {
    if (i !== index && i !== index - 1) return segment;
    return off[i] ? [points[i], points[i + 1]] : route(points[i], points[i + 1]);
  }));
  // The router starts on the nearest trail, so the waypoint moves to where its leg really begins.
  if (index < segments.length) points[index] = segments[index][0];
  else if (index > 0) points[index] = segments[index - 1][segments[index - 1].length - 1];
  return { points, segments: joinUp(segments), off };
}

/** Neighbouring legs must share their end, or the drawn line would have a gap. */
const joinUp = (segments: LngLat[][]) => segments.map((s, i) => {
  const before = i ? segments[i - 1].at(-1)! : null;
  return before && distance(before, s[0]) > 1 ? [before, ...s] : s;
});

/** The router starts on the nearest trail, so each waypoint moves to where its leg really begins. */
function settle(points: LngLat[], segments: LngLat[][], off: boolean[], changed: number[]): Plan {
  const at = [...points];
  for (const i of changed) {
    at[i] = segments[i][0];
    at[i + 1] = segments[i][segments[i].length - 1];
  }
  return { points: at, segments: joinUp(segments), off };
}

const leg = (from: LngLat, to: LngLat, handDrawn: boolean, route: Router) =>
  (handDrawn ? Promise.resolve([from, to]) : route(from, to));

/** Adds a waypoint into whichever leg passes nearest to it. */
export function insertAlong(plan: Plan, to: LngLat, route: Router): Promise<Plan> {
  const offsets = plan.segments.map((s) => snapToLine(s, cumulative(s), to)?.offset ?? Infinity);
  return insertInto(plan, offsets.indexOf(Math.min(...offsets)), to, route);
}

/** Adds a waypoint into one leg, as when that leg is dragged to a new place. */
export async function insertInto(plan: Plan, k: number, to: LngLat, route: Router): Promise<Plan> {
  if (k < 0 || k >= plan.segments.length) return plan;
  const off = flags(plan);
  const pair = await Promise.all([
    leg(plan.points[k], to, off[k], route), leg(to, plan.points[k + 1], off[k], route),
  ]);
  const points = [...plan.points.slice(0, k + 1), to, ...plan.points.slice(k + 1)];
  const segments = [...plan.segments.slice(0, k), ...pair, ...plan.segments.slice(k + 1)];
  return settle(points, segments, [...off.slice(0, k), off[k], ...off.slice(k)], [k, k + 1]);
}

/** Takes a waypoint out. An end just loses its leg; in the middle the two neighbours are joined. */
export async function removePoint(plan: Plan, index: number, route: Router): Promise<Plan> {
  const points = plan.points.filter((_, i) => i !== index);
  if (points.length < 2) return { points, segments: [], off: [] };
  const off = flags(plan);
  if (index === 0) return { points, segments: plan.segments.slice(1), off: off.slice(1) };
  if (index === plan.points.length - 1) return { points, segments: plan.segments.slice(0, -1), off: off.slice(0, -1) };
  const handDrawn = off[index - 1] || off[index];
  const joined = await leg(points[index - 1], points[index], handDrawn, route);
  const segments = [...plan.segments.slice(0, index - 1), joined, ...plan.segments.slice(index + 1)];
  return settle(points, segments, [...off.slice(0, index - 1), handDrawn, ...off.slice(index + 1)], [index - 1]);
}

/** Moves a waypoint to another place in the order. Legs that still join the same two points are kept. */
export async function reorderPoint(plan: Plan, from: number, to: number, route: Router): Promise<Plan> {
  if (from === to || to < 0 || to >= plan.points.length) return plan;
  const points = plan.points.filter((_, i) => i !== from);
  points.splice(to, 0, plan.points[from]);
  const before = flags(plan);
  const old = points.slice(1).map((end, i) => {
    const k = plan.points.indexOf(points[i]);
    return plan.points[k + 1] === end ? k : -1;
  });
  const off = old.map((k) => k >= 0 && before[k]);
  const segments = await Promise.all(old.map((k, i) => (k >= 0 ? plan.segments[k] : route(points[i], points[i + 1]))));
  return settle(points, segments, off, old.flatMap((k, i) => (k < 0 ? [i] : [])));
}
