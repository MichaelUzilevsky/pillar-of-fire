import { openDatabaseSync } from 'expo-sqlite';
import type { LngLat } from '../core/geo';
import type { TrackPoint } from '../core/gpx';

const db = openDatabaseSync('pillar-of-fire.db');
db.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS tracks (id INTEGER PRIMARY KEY AUTOINCREMENT, started INTEGER NOT NULL, ended INTEGER);
  CREATE TABLE IF NOT EXISTS fixes (
    track INTEGER NOT NULL, time INTEGER NOT NULL, lng REAL NOT NULL, lat REAL NOT NULL,
    alt REAL, accuracy REAL NOT NULL, locked INTEGER NOT NULL, PRIMARY KEY (track, time)
  );
`);

export function load<T>(key: string): T | null {
  const row = db.getFirstSync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
  return row ? (JSON.parse(row.value) as T) : null;
}

export function save(key: string, value: unknown): void {
  if (value === null || value === undefined) db.runSync('DELETE FROM kv WHERE key = ?', [key]);
  else db.runSync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]);
}

export const startTrack = (now: number) =>
  db.runSync('INSERT INTO tracks (started) VALUES (?)', [now]).lastInsertRowId;

export const endTrack = (id: number, now: number) =>
  void db.runSync('UPDATE tracks SET ended = ? WHERE id = ?', [now, id]);

export type StoredFix = { point: LngLat; alt: number | null; accuracy: number; time: number; locked: boolean };

export function addFix(track: number, f: StoredFix): void {
  db.runSync(
    'INSERT OR IGNORE INTO fixes (track, time, lng, lat, alt, accuracy, locked) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [track, Math.round(f.time), f.point[0], f.point[1], f.alt, f.accuracy, f.locked ? 1 : 0],
  );
}

export function trackPoints(track: number): TrackPoint[] {
  return db
    .getAllSync<{ lng: number; lat: number; alt: number | null; time: number }>(
      'SELECT lng, lat, alt, time FROM fixes WHERE track = ? AND accuracy <= 60 ORDER BY time', [track])
    .map((r) => ({ point: [r.lng, r.lat], time: r.time, ...(r.alt === null ? {} : { ele: r.alt }) }));
}

export type Recorded = { id: number; started: number; ended: number; points: number };

/** Finished hikes, newest first. */
export const recordedTracks = (): Recorded[] =>
  db.getAllSync<Recorded>(
    `SELECT t.id, t.started, t.ended, COUNT(f.time) AS points FROM tracks t JOIN fixes f ON f.track = t.id
     WHERE t.ended IS NOT NULL GROUP BY t.id HAVING points > 1 ORDER BY t.started DESC`);

export function deleteTrack(id: number): void {
  db.runSync('DELETE FROM fixes WHERE track = ?', [id]);
  db.runSync('DELETE FROM tracks WHERE id = ?', [id]);
}

/** How GPS behaved with the screen locked: number of positions and the longest silence, in seconds. */
export function lockedStats(track: number): { fixes: number; gap: number } {
  const times = db
    .getAllSync<{ time: number }>('SELECT time FROM fixes WHERE track = ? AND locked = 1 ORDER BY time', [track])
    .map((r) => r.time);
  let gap = 0;
  for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i] - times[i - 1]);
  return { fixes: times.length, gap: Math.round(gap / 1000) };
}
