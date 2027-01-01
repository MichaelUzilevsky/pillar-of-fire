export type WayKind = 'singletrack' | 'dirt' | 'jeep' | 'paved' | 'other';
export type Way = { kind: WayKind; metres: number };
export type Edge = { length?: number; use?: string; surface?: string };

function kindOf({ use, surface }: Edge): WayKind {
  if (surface?.startsWith('paved')) return 'paved';
  if (use === 'track') return 'jeep';
  if (surface === 'path') return 'singletrack';
  return surface === 'impassable' || !surface ? 'other' : 'dirt';
}

/**
 * Ground underfoot from the router's `trace_attributes` answer (lengths in km), longest first.
 * Whatever part of the route it couldn't match, such as a hand-drawn leg, is `other`.
 */
export function wayTypes(edges: Edge[], routeMetres: number): Way[] {
  const sums = new Map<WayKind, number>();
  for (const edge of edges) {
    const kind = kindOf(edge);
    sums.set(kind, (sums.get(kind) ?? 0) + (edge.length ?? 0) * 1000);
  }
  if (!sums.size) return [];
  const matched = [...sums.values()].reduce((a, b) => a + b, 0);
  const rest = routeMetres - matched;
  if (rest > routeMetres * 0.02) sums.set('other', (sums.get('other') ?? 0) + rest);
  return [...sums].map(([kind, metres]) => ({ kind, metres: Math.round(metres) })).sort((a, b) => b.metres - a.metres);
}
