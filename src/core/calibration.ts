/** One finished hike: how long you took compared with the formula. */
export type Sample = { track: number; time: number; ratio: number; use: boolean };

/** The walking factor from the hikes you left ticked. Each moves a third of the way, oldest first. */
export const factorFrom = (samples: Sample[]) =>
  [...samples].sort((a, b) => a.time - b.time).filter((s) => s.use)
    .reduce((f, s) => f + (s.ratio - f) / 3, 1);
