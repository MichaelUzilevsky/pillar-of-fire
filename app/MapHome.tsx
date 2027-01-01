import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Layers } from '../map-style/style';
import type { LngLat } from '../src/core/geo';
import { parseCoords } from '../src/core/grid';
import type { Place } from '../src/core/places';
import { trekLine, type Trek } from '../src/core/trek';
import { savedTreks } from '../src/data/treks';
import type { SearchEntry } from '../src/data/pack';
import { t } from '../src/i18n';
import { placeName } from '../src/i18n/format';
import { F } from './fonts';
import { C, RADIUS, SHADOW } from './theme';
import { Button, Field, s } from './ui';

export type Hit = { key: string; label: string; point: LngLat; trek?: Trek; place?: Place };

const LIMIT = 8;

export function find(text: string, places: Place[], index: SearchEntry[]): Hit[] {
  const query = text.trim().toLocaleLowerCase();
  const point = parseCoords(query);
  if (point) return [{ key: 'coords', label: query, point }];
  if (query.length < 2) return [];
  const has = (...names: (string | undefined)[]) => names.some((n) => n?.toLocaleLowerCase().includes(query));
  const treks = savedTreks().filter((x) => has(x.name) && x.segments.length)
    .map((trek) => ({ key: trek.id, label: trek.name, point: trekLine(trek)[0], trek }));
  const named = places.filter((p) => has(p.name, p.name_en))
    .map((place) => ({ key: place.id, label: `${placeName(place)} · ${t.kinds[place.class]}`, point: place.point, place }));
  const other = index.filter((e) => has(e.name, e.name_en))
    .map((e) => ({ key: `${e.name}${e.point.join()}`, label: placeName(e), point: e.point }));
  return [...treks, ...other, ...named].slice(0, LIMIT);
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={{
        minHeight: 48, paddingHorizontal: 16, borderRadius: RADIUS.pill, justifyContent: 'center',
        backgroundColor: on ? C.actionSubtle : C.card, borderWidth: 1, borderColor: on ? C.action : C.hairline, ...SHADOW,
      }}>
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function SosButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t.emergency} onPress={onPress}
      style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center', ...SHADOW }}>
      <Text style={[s.buttonText, { color: C.onDanger, fontFamily: F.bold }]}>{t.sos}</Text>
    </Pressable>
  );
}

/** Search, layer chips and the way into planning, floating over the map. */
export function MapHome({ places, index, layers, onLayers, onHit, status }: {
  places: Place[]; index: SearchEntry[]; layers: Layers; onLayers: (next: Layers) => void;
  onHit: (hit: Hit) => void; status: string;
}) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const hits = useMemo(() => find(query, places, index), [query, places, index]);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, start: 12, end: 12, gap: 8 }}>
      <View style={[s.row, { alignItems: 'center' }]}>
        <Field label={t.search} value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search"
          clearButtonMode="while-editing" style={[{ flex: 1, height: 48, borderRadius: RADIUS.pill, backgroundColor: C.card }, SHADOW]} />
      </View>
      {query.trim().length > 1 && (
        <View style={{ gap: 4 }}>
          {hits.map((hit) => (
            <Button key={hit.key} label={hit.label} onPress={() => {
              setQuery('');
              onHit(hit);
            }} />
          ))}
          {!hits.length && <View style={{ backgroundColor: C.card, padding: 12, borderRadius: RADIUS.card }}><Text style={s.body}>{t.noResults}</Text></View>}
        </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(Object.keys(t.layerNames) as (keyof Layers)[]).map((key) => (
          <Chip key={key} label={t.layerNames[key]} on={layers[key]} onPress={() => onLayers({ ...layers, [key]: !layers[key] })} />
        ))}
      </ScrollView>
      <Text style={[s.caption, { alignSelf: 'flex-start', backgroundColor: C.card, paddingHorizontal: 6, borderRadius: 4 }]}>{status}</Text>
    </View>
  );
}
