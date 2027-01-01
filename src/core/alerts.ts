/** What to tell a walker, and when. Pure, so it survives a restart and can be tested. */
export type AlertKind = 'off-route' | 'back' | 'water' | 'sunset' | 'zone';

export type AlertState = {
  offAlertAt: number;
  mutedUntil: number;
  wasOff: boolean;
  waterId: string | null;
  sunsetWarned: boolean;
  /** Where the day being judged ends: a new day may be warned about again. */
  day: number;
  inZone: boolean;
};

export const ALERT_START: AlertState = {
  offAlertAt: 0, mutedUntil: 0, wasOff: false, waterId: null, sunsetWarned: false, day: 0, inZone: false,
};

export type Situation = {
  now: number;
  offRoute: boolean;
  /** The next water ahead and how far it is. */
  water: { id: string; metres: number } | null;
  day: number;
  /** Minutes of daylight left on arrival; null when there is no arrival estimate. */
  margin: number | null;
  /** Metres to a mapped firing zone, null when none is near or it couldn't be checked. */
  zone: number | null;
};

const REPEAT_MS = 45_000;
const WATER_M = 200;
export const MUTE_MS = 5 * 60_000;

export function nextAlerts(prev: AlertState, now: Situation, sunsetBuffer: number): { state: AlertState; alerts: AlertKind[] } {
  const state: AlertState = { ...prev, wasOff: now.offRoute, day: now.day, sunsetWarned: prev.sunsetWarned && prev.day === now.day };
  const alerts: AlertKind[] = [];
  if (now.offRoute) {
    if (now.now >= prev.mutedUntil && now.now - prev.offAlertAt >= REPEAT_MS) {
      alerts.push('off-route');
      state.offAlertAt = now.now;
    }
  } else {
    if (prev.wasOff) alerts.push('back');
    state.offAlertAt = 0;
    state.mutedUntil = 0;
  }
  if (now.water && now.water.metres <= WATER_M && now.water.id !== prev.waterId) {
    alerts.push('water');
    state.waterId = now.water.id;
  }
  if (now.margin !== null && now.margin < sunsetBuffer && !state.sunsetWarned) {
    alerts.push('sunset');
    state.sunsetWarned = true;
  }
  if (now.zone !== null && !prev.inZone) alerts.push('zone');
  state.inZone = now.zone !== null;
  return { state, alerts };
}

const CRITICAL: AlertKind[] = ['off-route', 'zone', 'sunset'];
export const speaks = (kind: AlertKind, voice: 'off' | 'critical' | 'all') =>
  voice === 'all' || (voice === 'critical' && CRITICAL.includes(kind));
