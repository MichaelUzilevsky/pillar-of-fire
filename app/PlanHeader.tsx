import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LngLat } from '../src/core/geo';
import { nearestPlace } from '../src/core/places';
import { RANGES, type Prefs } from '../src/core/prefs';
import type { SearchEntry } from '../src/data/pack';
import { t } from '../src/i18n';
import { coords, placeName } from '../src/i18n/format';
import { Chip, find } from './MapHome';
import { C, RADIUS, SHADOW } from './theme';
import { Button, Choice, Field, s, Stepper } from './ui';
import type { PlanState } from './usePlan';

const NAME_WITHIN_M = 200;

/** What to call a waypoint: the named place it is on, or else its coordinates. */
export function pointName(point: LngLat, plan: PlanState, prefs: Prefs): string {
  const place = nearestPlace(plan.places ?? [], point, NAME_WITHIN_M);
  return (place && placeName(place)) || coords(point, prefs.coords);
}

type End = 'start' | 'destination';
export type Insert = 'end' | 'along';

const panel = { backgroundColor: C.card, borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.hairline, ...SHADOW } as const;

/** Over the planner's map: where from and where to, then how the next tap behaves. */
export function PlanHeader({ plan, prefs, onPrefs, index, snap, onSnap, insert, onInsert, onFound }: {
  plan: PlanState; prefs: Prefs; onPrefs: (next: Prefs) => void; index: SearchEntry[];
  snap: boolean; onSnap: (on: boolean) => void; insert: Insert; onInsert: (next: Insert) => void;
  /** A place picked by name, so the map can go there. */
  onFound: (point: LngLat) => void;
}) {
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState<End | null>(null);
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState(false);
  const { points } = plan.trek;
  const hits = useMemo(() => (editing ? find(query, plan.places ?? [], index) : []), [editing, query, plan.places, index]);

  const choose = (end: End, point: LngLat) => {
    setEditing(null);
    setQuery('');
    onFound(point);
    if (end === 'start') return void (points.length ? plan.move(0, point) : plan.add(point, snap));
    if (points.length > 1) return void plan.move(points.length - 1, point);
    if (points.length === 1) void plan.add(point, snap);
    else plan.setMessage(t.startFirst);
  };

  const row = (end: End, label: string, point: LngLat | undefined) => (editing === end ? (
    <Field label={label} value={query} onChangeText={setQuery} autoFocus autoCorrect={false} returnKeyType="search"
      onBlur={() => { if (!query) setEditing(null); }} />
  ) : (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { setQuery(''); setEditing(end); }}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: C.accent, backgroundColor: end === 'start' ? C.accent : C.card }} />
      <Text numberOfLines={1} style={[s.body, { flex: 1, color: point ? C.ink : C.soft }]}>{point ? pointName(point, plan, prefs) : label}</Text>
    </Pressable>
  ));

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, start: 12, end: 12, gap: 8 }}>
      {!plan.trek.imported && (points.length < 2 || editing) && (
        <View style={panel}>
          {row('start', t.start, points[0])}
          <View style={{ height: 1, backgroundColor: C.hairline }} />
          {row('destination', t.destination, points.length > 1 ? points[points.length - 1] : undefined)}
        </View>
      )}
      {editing && query.trim().length > 1 && (
        <View style={{ gap: 4 }}>
          {hits.map((hit) => <Button key={hit.key} label={hit.label} onPress={() => choose(editing, hit.point)} />)}
          {!hits.length && <View style={[panel, { padding: 12 }]}><Text style={s.body}>{t.noResults}</Text></View>}
        </View>
      )}
      <View style={[s.row, { alignSelf: 'flex-start' }]}>
        <Chip label={snap ? t.snapOn : t.freehand_} on={snap} onPress={() => onSnap(!snap)} />
        <Chip label={t.preferences} on={options} onPress={() => setOptions(!options)} />
      </View>
      {points.length > 1 && !plan.trek.imported && (
        <View style={[panel, { alignSelf: 'flex-start' }]}>
          <Choice value={insert} options={[['end', t.addEnd], ['along', t.alongRoute]]} onChange={onInsert} />
        </View>
      )}
      {options && (
        <View style={[panel, { padding: 12, gap: 6 }]}>
          <Stepper label={t.maxDifficulty} value={t.grades[prefs.maxDifficulty]}
            onLess={() => onPrefs({ ...prefs, maxDifficulty: Math.max(RANGES.maxDifficulty.min, prefs.maxDifficulty - 1) })}
            onMore={() => onPrefs({ ...prefs, maxDifficulty: Math.min(RANGES.maxDifficulty.max, prefs.maxDifficulty + 1) })} />
          <Text style={s.caption}>{t.prefsNote}</Text>
        </View>
      )}
    </View>
  );
}
