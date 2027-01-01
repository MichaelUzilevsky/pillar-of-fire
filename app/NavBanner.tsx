import { Text, View } from 'react-native';
import { mute, setPaused } from '../src/data/session';
import { ltr, t } from '../src/i18n';
import { C, RADIUS, SHADOW } from './theme';
import { Button, s } from './ui';
import type { Facts, Hike } from './useHikeFacts';

const TONES = {
  plain: [C.card, C.ink], off: [C.danger, C.onDanger], paused: [C.warnSoft, C.warnInk],
} as const;

/** The one thing to know right now, over the top of the map. */
export function NavBanner({ hike, facts, straightBack, onRouteBack }: {
  hike: Hike; facts: Facts; straightBack: boolean; onRouteBack: () => void;
}) {
  const { offMetres, accuracy, paused } = facts;
  const muted = (hike.session.alerts?.mutedUntil ?? 0) > Date.now();
  const tone = paused ? 'paused' : offMetres !== null ? 'off' : 'plain';
  const [backgroundColor, color] = TONES[tone];
  const gps = accuracy === null ? t.waitingGps : ltr(t.gps(accuracy));

  const headline = paused ? t.pausedTitle
    : offMetres !== null ? t.offRouteBanner(t.km(offMetres))
    : facts.headline;
  // Anything that means the app is not watching for you has to be readable here, not down in the drawer.
  const notes = paused ? [t.pausedBody] : [
    t.rec,
    facts.weak && accuracy !== null ? t.gpsWeak : offMetres === null && accuracy !== null ? t.onRoute : null,
    !facts.zonesChecked ? t.noZoneCheck : null,
    // The arrival time is also coloured, but colour alone says nothing to some eyes.
    facts.arrivalState === 'dark' ? t.darkWarning
      : facts.arrivalState === 'tight' ? t.tightDaylight(Math.round(facts.margin!)) : null,
    offMetres !== null && straightBack ? t.straightBack : null,
  ];

  return (
    <View accessibilityLiveRegion="polite"
      style={[{ backgroundColor, borderRadius: RADIUS.card, padding: 14, gap: 6 }, SHADOW]}>
      <Text style={[s.title, { color }]}>{headline}</Text>
      <Text style={[s.body, s.numbers, { color }]}>{[...notes, gps].filter(Boolean).join(' · ')}</Text>
      {paused && <View style={s.row}><Button label={t.resumeHike} kind="main" onPress={() => setPaused(false)} /></View>}
      {!paused && offMetres !== null && (
        <View style={s.row}>
          <Button label={t.routeBack} onPress={onRouteBack} />
          <Button label={muted ? t.muted : t.muteFive} disabled={muted} onPress={mute} />
        </View>
      )}
    </View>
  );
}
