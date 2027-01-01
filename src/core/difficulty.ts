/** `hardest` is a SAC grade 1 to 6; `mapped` is the share of the route that has any grade. */
export type Difficulty = { hardest: number; mapped: number };

/** Reads the router's `trace_attributes` answer. Null when no part of the route is graded. */
export function difficultyStats(answer: { edges?: { length?: number; sac_scale?: number }[] }): Difficulty | null {
  let total = 0;
  let graded = 0;
  let hardest = 0;
  for (const edge of answer.edges ?? []) {
    const length = edge.length ?? 0;
    const grade = edge.sac_scale ?? 0;
    total += length;
    if (grade > 0) graded += length;
    hardest = Math.max(hardest, grade);
  }
  return hardest && total ? { hardest, mapped: graded / total } : null;
}
