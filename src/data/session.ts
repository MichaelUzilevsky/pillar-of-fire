import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';
import device from '../../modules/device';
import { ALERT_START, MUTE_MS, nextAlerts, speaks, type AlertKind, type AlertState } from '../core/alerts';
import { daylightMargin } from '../core/daylight';
import type { Profile } from '../core/elevation';
import { cumulative, type LngLat } from '../core/geo';
import type { Areas } from '../core/hazards';
import { follow, NAV_START, remaining, wayBack, type NavState } from '../core/navigate';
import { isReliable, isWater, mayHaveWater, nextAhead, placesAlong, type Found } from '../core/places';
import { sliceProfile, todayEnd } from '../core/stages';
import { pause, unpause, type Paused } from '../core/hike';
import type { Cache } from '../core/trek';
import { dayKey } from '../core/weather';
import { zoneDistance } from '../core/zones';
import { speechLanguage, t } from '../i18n';
import { addFix, endTrack, load, save, startTrack, type StoredFix } from './db';
import { installedPack, packPlaces, warningAreas } from './pack';
import { loadPrefs } from './prefs';
import { waterChecks } from './treks';

const TASK = 'pillar-of-fire-gps';
/** How far to the side of the route water still counts as on it. */
export const REACH_M = 300;

/** `dayEnds` are distances along the line where each day of a longer trek finishes. */
export type Route = { line: LngLat[]; profile: Profile | null; dayEnds?: number[]; caches?: Cache[]; points?: LngLat[] };
export type Session = Paused & {
  track: number; kind: 'hike' | 'gps-test'; nav: NavState; testAlertSent: boolean;
  alerts?: AlertState;
  started?: number;
  /** Battery level, 0 to 1, when recording began. */
  battery?: number | null;
};
export type Live = { session: Session; route: Route | null; last: StoredFix | null; offset: number };

// Kept in memory for speed and in the database so a hike survives the app being closed.
let live: Live | null = null;
let cum: number[] = [];
/** What alerts need from the pack. Null parts mean that check can't be made. */
let around: { water: Found[] | null; areas: Areas | null } = { water: null, areas: null };
const listeners = new Set<() => void>();

export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const changed = () => listeners.forEach((fn) => fn());

async function loadAround(route: Route): Promise<void> {
  const [places, areas] = await Promise.all([
    packPlaces().catch((e) => (console.warn('places', e), null)),
    warningAreas().catch((e) => (console.warn('areas', e), null)),
  ]);
  around = { water: places && placesAlong(route.line, places, REACH_M).filter(isWater), areas };
}

export function current(): Live | null {
  if (!live) {
    const session = load<Session>('session');
    if (session) {
      const route = session.kind === 'hike' ? load<Route>('active-route') : null;
      live = { session, route, last: null, offset: NaN };
      cum = route ? cumulative(route.line) : [];
      if (route) void loadAround(route);
    }
  }
  return live;
}

const announce = (kind: AlertKind | 'arrived' | 'test', title: string, body: string) => {
  const prefs = loadPrefs();
  const spoken = kind === 'test' || kind === 'arrived' ? prefs.voice === 'all' || kind === 'test' : speaks(kind, prefs.voice);
  device?.cue(title, body, spoken ? speechLanguage : null, prefs.vibrate ? kind : null).catch((e) => console.warn('cue', e));
};

export const compass = (bearing: number) => t.compass[Math.round(bearing / 45) % 8];

/** Minutes of daylight left on arrival at today's end, or null without heights. */
export function marginNow(route: Route, along: number, point: LngLat): number | null {
  const { profile } = route;
  if (!profile) return null;
  const end = todayEnd(route.dayEnds, along, profile.at[profile.at.length - 1]);
  if (end <= along) return null;
  return daylightMargin(new Date(), remaining(sliceProfile(profile, along, end), along, loadPrefs().walker).minutes, point);
}

/** False when nobody is watching for firing zones here: the list didn't load, or you left the map. */
export function zonesChecked(point: LngLat | null): boolean {
  const bbox = installedPack()?.bbox;
  if (!around.areas || !bbox) return false;
  return !point || (point[0] >= bbox[0] && point[1] >= bbox[1] && point[0] <= bbox[2] && point[1] <= bbox[3]);
}

function check(now: Live, route: Route, fix: StoredFix): void {
  const { session } = now;
  const prefs = loadPrefs();
  const along = session.nav.along;
  const today = dayKey(new Date());
  const checks = waterChecks();
  const water = around.water && nextAhead(around.water, along, (p) => mayHaveWater(p, checks, today, prefs.springTrustDays));
  const { state, alerts } = nextAlerts(session.alerts ?? ALERT_START, {
    now: fix.time,
    offRoute: session.nav.offRoute,
    water: water ? { id: water.id, metres: water.along - along } : null,
    day: todayEnd(route.dayEnds, along, cum[cum.length - 1]),
    margin: marginNow(route, along, fix.point),
    zone: around.areas && zoneDistance(around.areas, fix.point, prefs.zoneWarnM),
  }, prefs.sunsetBufferMin);
  session.alerts = state;
  for (const kind of alerts) {
    if (kind === 'off-route') {
      const back = wayBack(route.line, fix.point);
      announce(kind, t.offRoute, t.wayBack(t.km(back.metres), compass(back.bearing)));
    } else if (kind === 'back') announce(kind, t.backOnRoute, t.backOnRouteBody);
    else if (kind === 'water' && water) {
      const sure = isReliable(water, checks, today, prefs.springTrustDays);
      announce(kind, t.cueWater, t.cueWaterBody(Math.round((water.along - along) / 10) * 10, sure));
    } else if (kind === 'sunset') announce(kind, t.cueSunset, t.cueSunsetBody(Math.round(-(marginNow(route, along, fix.point) ?? 0))));
    else if (kind === 'zone') announce(kind, t.cueZone, t.cueZoneBody);
  }
}

function onFix(now: Live, fix: StoredFix): void {
  const { session } = now;
  now.last = fix;
  // Paused: the position still shows and an emergency can still use it, but nothing is recorded or judged.
  if (session.pausedAt !== undefined) return;
  addFix(session.track, fix);
  if (session.kind === 'gps-test') {
    if (fix.locked && !session.testAlertSent) {
      session.testAlertSent = true;
      announce('test', t.testAlert, t.testAlertBody);
    }
  } else if (now.route) {
    const update = follow(now.route.line, cum, session.nav, fix, loadPrefs().offRouteM);
    const wasOff = session.nav.offRoute;
    session.nav = update.state;
    if (wasOff !== update.state.offRoute) startGps().catch((e) => console.warn('gps', e));
    if (update.usable) {
      now.offset = update.offset;
      check(now, now.route, fix);
    }
    if (update.event === 'arrived') announce('arrived', t.arrived, t.arrivedBody);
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

  const started = Date.now();
  const session: Session = {
    track: startTrack(started), kind, nav: NAV_START, testAlertSent: false, started, battery: device?.battery() ?? null,
  };
  save('active-route', route);
  save('session', session);
  live = { session, route, last: null, offset: NaN };
  cum = route ? cumulative(route.line) : [];
  around = { water: null, areas: null };
  if (route) await loadAround(route);
  try {
    await startGps();
  } catch (e) {
    await finish();
    throw e;
  }
  changed();
  return true;
}

/** Normal and balanced keep full accuracy; ultra asks for far fewer positions. */
const startGps = () => {
  const session = current()?.session;
  const mode = session?.kind === 'hike' ? loadPrefs().navMode : 'normal';
  const off = !!session?.nav.offRoute;
  return Location.startLocationUpdatesAsync(TASK, {
    accuracy: mode === 'ultra' ? Location.Accuracy.High : Location.Accuracy.BestForNavigation,
    // Still enough positions to notice you have left the route.
    distanceInterval: off ? 0 : mode === 'normal' ? 5 : mode === 'balanced' ? 10 : 20,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: 'Pillar of Fire', notificationBody: t.position, killServiceOnDestroy: false },
  });
};

/** Applies a changed power mode to a hike already under way. */
export async function restartGps(): Promise<void> {
  if (current()) await startGps();
}

/** Stops or restarts recording and alerts. Survives the app being closed. */
export function setPaused(paused: boolean): void {
  const now = current();
  if (!now) return;
  now.session = paused ? pause(now.session, Date.now()) : unpause(now.session, Date.now());
  save('session', now.session);
  changed();
}

/** Silences off-route alerts for five minutes. */
export function mute(): void {
  const now = current();
  if (!now) return;
  now.session.alerts = { ...(now.session.alerts ?? ALERT_START), mutedUntil: Date.now() + MUTE_MS };
  save('session', now.session);
  changed();
}

/** On app start: make sure GPS is still running for a hike that was interrupted. */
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
