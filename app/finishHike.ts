import device from '../modules/device';
import { summarize } from '../src/core/summary';
import type { Walker } from '../src/core/walktime';
import { trackPoints } from '../src/data/db';
import { current, finish } from '../src/data/session';
import type { Finished } from './HikeSummary';

/** Ends the recording and works out what happened. Null when there was nothing to end. */
export async function finishHike(walker: Walker): Promise<Finished | null> {
  const ended = current();
  const track = await finish();
  if (track === null || !ended) return null;
  const points = trackPoints(track);
  const profile = ended.route?.profile ?? null;
  const started = ended.session.started ?? points[0]?.time ?? Date.now();
  return {
    track,
    points,
    summary: summarize(points, {
      profile,
      // Only a completed route says anything about your pace on it.
      completed: !!profile && ended.session.nav.along > 0.9 * profile.at[profile.at.length - 1],
      walker,
      totalMin: (Date.now() - started) / 60_000,
      batteryStart: ended.session.battery ?? null,
      batteryEnd: device?.battery() ?? null,
    }),
  };
}
