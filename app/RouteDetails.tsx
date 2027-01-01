import { Text, View } from 'react-native';
import { levelOf } from '../src/core/difficulty';
import type { Prefs } from '../src/core/prefs';
import type { Way, WayKind } from '../src/core/waytypes';
import type { Analysis } from '../src/data/router';
import { t } from '../src/i18n';
import { placeName } from '../src/i18n/format';
import { pointName } from './PlanHeader';
import { C } from './theme';
import { Button, LevelPill, Notice, s, Section } from './ui';
import type { PlanState } from './usePlan';

/** Easy, Moderate or Hard, with a line on what that means underfoot. */
export function DifficultyBadge({ analysis }: { analysis: Analysis | null | undefined }) {
  if (!analysis) return <Text style={s.caption}>{analysis === undefined ? t.working : t.difficultyUnchecked}</Text>;
  const { difficulty } = analysis;
  if (difficulty === 'none') return <Text style={s.caption}>{t.difficultyUnknown}</Text>;
  const level = levelOf(difficulty.hardest);
  return (
    <View style={{ gap: 2 }}>
      <View style={[s.row, { alignItems: 'center' }]}>
        <LevelPill level={level} />
        <Text style={[s.caption, { flex: 1 }]}>{t.footing[level]}</Text>
      </View>
      <Text style={s.caption}>{t.difficulty(t.grades[difficulty.hardest], Math.round(difficulty.mapped * 100))}</Text>
    </View>
  );
}

const WAY_COLOURS: Record<WayKind, string> = { singletrack: C.action, dirt: C.accent, jeep: C.warn, paved: C.soft, other: C.line };

/** What is underfoot, as one bar split by distance. */
export function WayBar({ ways }: { ways: Way[] }) {
  if (!ways.length) return null;
  return (
    <Section title={t.waysTitle}>
      <View style={{ flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden' }}>
        {ways.map((way) => <View key={way.kind} style={{ flex: Math.max(1, way.metres), backgroundColor: WAY_COLOURS[way.kind] }} />)}
      </View>
      {ways.map((way) => (
        <View key={way.kind} style={[s.row, { alignItems: 'center' }]}>
          <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: WAY_COLOURS[way.kind] }} />
          <Text style={[s.body, { flex: 1 }]}>{t.wayNames[way.kind]}</Text>
          <Text style={[s.body, s.numbers]}>{t.km(way.metres)}</Text>
        </View>
      ))}
    </Section>
  );
}

/** The route cut into days, each flagged if it is over your limits. */
export function DayList({ plan, prefs }: { plan: PlanState; prefs: Prefs }) {
  const { days, found, trek, setTrek } = plan;
  const camps = found?.filter((p) => p.class === 'camp_site') ?? [];
  if (!days.length) return null;
  return (
    <Section title={t.splitDays}>
      {days.map((day, i) => (
        <View key={day.to} style={{ gap: 4 }}>
          <Text style={s.heading}>{t.dayN(i + 1)}</Text>
          <Text style={[s.body, s.numbers]}>
            {t.dayTotals(t.km(day.metres), t.metres(day.climb), t.metres(day.descent), t.duration(day.minutes))}
          </Text>
          {i < days.length - 1 && <Text style={s.caption}>{day.camp ? t.nightAt(placeName(day.camp) || t.kinds.camp_site) : t.noCamp}</Text>}
          {day.metres > prefs.dayKm * 1000 + 100 && <Notice tone="warn">{t.overKm(t.km(prefs.dayKm * 1000))}</Notice>}
          {day.climb > prefs.dayClimb + 20 && <Notice tone="warn">{t.overClimb(t.metres(prefs.dayClimb))}</Notice>}
        </View>
      ))}
      {camps.map((camp) => {
        const chosen = trek.stops.includes(camp.along);
        return (
          <Button key={camp.id} kind={chosen ? 'main' : 'plain'}
            label={`${chosen ? t.dontSleep : t.sleepHere}: ${placeName(camp) || t.kinds.camp_site} · ${t.km(camp.along)}`}
            onPress={() => setTrek((old) => ({
              ...old, stops: chosen ? old.stops.filter((x) => x !== camp.along) : [...old.stops, camp.along].sort((a, b) => a - b),
            }))} />
        );
      })}
      {trek.stops.length > 0 && <Button label={t.autoDays} onPress={() => setTrek((old) => ({ ...old, stops: [] }))} />}
    </Section>
  );
}

/** The waypoints in order, to move or delete. */
export function WaypointList({ plan, prefs }: { plan: PlanState; prefs: Prefs }) {
  const { points, imported } = plan.trek;
  if (imported || !points.length) return null;
  const key = (label: string, sign: string, disabled: boolean, onPress: () => void) => (
    <View style={{ flexDirection: 'row' }}><Button compact label={sign} accessibilityLabel={label} disabled={disabled} onPress={onPress} /></View>
  );
  return (
    <Section title={t.points}>
      {points.map((point, i) => (
        <View key={`${i}-${point.join()}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[s.body, s.numbers, { flex: 1 }]} numberOfLines={2}>{`${i + 1}. ${pointName(point, plan, prefs)}`}</Text>
          {key(`${t.moveUp} ${i + 1}`, '↑', plan.busy || i === 0, () => void plan.reorder(i, i - 1))}
          {key(`${t.moveDown} ${i + 1}`, '↓', plan.busy || i === points.length - 1, () => void plan.reorder(i, i + 1))}
          {key(`${t.remove} ${i + 1}`, '✕', plan.busy, () => void plan.remove(i))}
        </View>
      ))}
    </Section>
  );
}
