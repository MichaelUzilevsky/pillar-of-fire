import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';
import device from '../../modules/device';
import type { Profile } from '../core/elevation';
import { cumulative, type LngLat } from '../core/geo';
import { follow, NAV_START, wayBack, type NavState } from '../core/navigate';
import { speechLanguage, t } from '../i18n';
import { loadPrefs } from './prefs';
import { addFix, endTrack, load, save, startTrack, type StoredFix } from './db';

const TASK = 'pillar-of-fire-gps';

/** `dayEnds` are distances along the line where each day of a longer trek finishes. */
export type Route = { line: LngLat[]; profile: Profile | null; dayEnds?: number[] };
export type Session = { track: number; kind: 'hike' | 'gps-test'; nav: NavState; testAlertSent: boolean };
export type Live = { session: Session; route: Route | null; last: StoredFix | null; offset: number };

// Kept in memory for speed and in the database so a hike survives the app being closed.
let live: Live | null = null;
let cum: number[] = [];
const listeners = new Set<() => void>();

export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const changed = () => listeners.forEach((fn) => fn());

export function current(): Live | null {
  if (!live) {
    const session = load<Session>('session');
    if (session) {
      const route = session.kind === 'hike' ? load<Route>('active-route') : null;
      live = { session, route, last: null, offset: NaN };
      cum = route ? cumulative(route.line) : [];
    }
  }
  return live;
}

const announce = (title: string, body: string) => {
  device?.alert(title, body, speechLanguage).catch(() => {});
};

export const compass = (bearing: number) => t.compass[Math.round(bearing / 45) % 8];

function onFix(now: Live, fix: StoredFix): void {
  const { session } = now;
  addFix(session.track, fix);
  now.last = fix;
  if (session.kind === 'gps-test') {
    if (fix.locked && !session.testAlertSent) {
      session.testAlertSent = true;
      announce(t.testAlert, t.testAlertBody);
    }
  } else if (now.route) {
    const update = follow(now.route.line, cum, session.nav, fix);
    session.nav = update.state;
    if (update.usable) now.offset = update.offset;
    if (update.event === 'left-route') {
      const back = wayBack(now.route.line, fix.point);
      announce(t.offRoute, t.wayBack(t.km(back.metres), compass(back.bearing)));
    } else if (update.event === 'back-on-route') announce(t.backOnRoute, t.backOnRouteBody);
    else if (update.event === 'arrived') announce(t.arrived, t.arrivedBody);
  }
  save('session', session);
}

// Must run at startup, outside any component: iOS may wake the app in the background just for this.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations) return;
  const now = current();
  if (!now) {
    await Location.stopLocationUpdatesAsync(TASK).catch(() => {});
    return;
  }
  const locked = AppState.currentState !== 'active';
  for (const { coords, timestamp } of data.locations) {
    onFix(now, {
      point: [coords.longitude, coords.latitude],
      alt: coords.altitude,
      accuracy: coords.accuracy ?? 999,
      time: timestamp,
      locked,
    });
  }
  changed();
});

/** Starts recording. Returns false when the location permission is refused. */
export async function begin(kind: Session['kind'], route: Route | null): Promise<boolean> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return false;
  // "Always" lets iOS bring recording back if it closes the app. Recording works without it too.
  await Location.requestBackgroundPermissionsAsync().catch(() => {});
  await device?.requestAlerts().catch(() => false);

  const session: Session = { track: startTrack(Date.now()), kind, nav: NAV_START, testAlertSent: false };
  save('active-route', route);
  save('session', session);
  live = { session, route, last: null, offset: NaN };
  cum = route ? cumulative(route.line) : [];
  try {
    await startGps();
  } catch (e) {
    await finish();
    throw e;
  }
  changed();
  return true;
}

const startGps = () => {
  const saver = loadPrefs().batterySaver && current()?.session.kind === 'hike';
  return Location.startLocationUpdatesAsync(TASK, {
    accuracy: saver ? Location.Accuracy.High : Location.Accuracy.BestForNavigation,
    // Fewer positions in battery saver: still enough to notice you have left the route.
    distanceInterval: saver ? 20 : 5,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: 'Pillar of Fire', notificationBody: t.position, killServiceOnDestroy: false },
  });
};

/** Applies a changed battery setting to a hike already under way. */
export async function restartGps(): Promise<void> {
  if (current()) await startGps();
}

/** On app start: carry on with a hike that was interrupted, for example by a phone restart. */
export async function resume(): Promise<void> {
  if (!current()) return;
  if (!(await Location.hasStartedLocationUpdatesAsync(TASK))) await startGps();
}

export async function finish(): Promise<number | null> {
  const now = current();
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
  if (!now) return null;
  endTrack(now.session.track, Date.now());
  save('session', null);
  save('active-route', null);
  live = null;
  changed();
  return now.session.track;
}
