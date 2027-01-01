/** The planner drawer's heights, as shares of the screen: peek, half, full. */
export const DETENTS = [0.24, 0.48, 0.82] as const;
const SWIPE_PX = 30;

/** Where the drawer goes after a drag of `dy` points (down is positive). A tap opens it further. */
export function nextDetent(current: number, dy: number): number {
  const last = DETENTS.length - 1;
  if (Math.abs(dy) < SWIPE_PX) return current === last ? 0 : current + 1;
  return Math.max(0, Math.min(last, current + (dy < 0 ? 1 : -1)));
}
