import { Text } from 'react-native';
import { RANGES, type Prefs } from '../src/core/prefs';
import { t } from '../src/i18n';
import { Button, s, Screen, Stepper } from './ui';

type Key = keyof typeof RANGES;

const bump = (value: number, key: Key, direction: number) =>
  Math.min(RANGES[key].max, Math.max(RANGES[key].min, value + direction * RANGES[key].step));

export function SettingsScreen({ prefs, onChange, onClose }: {
  prefs: Prefs; onChange: (next: Prefs) => void; onClose: () => void;
}) {
  const walker = (key: 'flatSpeed' | 'packKg', label: string, show: (v: number) => string) => (
    <Stepper label={label} value={show(prefs.walker[key])}
      onLess={() => onChange({ ...prefs, walker: { ...prefs.walker, [key]: bump(prefs.walker[key], key, -1) } })}
      onMore={() => onChange({ ...prefs, walker: { ...prefs.walker, [key]: bump(prefs.walker[key], key, 1) } })} />
  );
  const plain = (key: 'dayKm' | 'dayClimb' | 'litresPerHour' | 'maxDifficulty', label: string, show: (v: number) => string) => (
    <Stepper label={label} value={show(prefs[key])}
      onLess={() => onChange({ ...prefs, [key]: bump(prefs[key], key, -1) })}
      onMore={() => onChange({ ...prefs, [key]: bump(prefs[key], key, 1) })} />
  );
  return (
    <Screen title={t.settings} onClose={onClose}>
      {walker('flatSpeed', t.flatSpeed, t.kmh)}
      {walker('packKg', t.packKg, t.kg)}
      {plain('dayKm', t.dayKm, (v) => t.km(v * 1000))}
      {plain('dayClimb', t.dayClimb, t.metres)}
      {plain('litresPerHour', t.litresPerHour, t.litres)}
      {plain('maxDifficulty', t.maxDifficulty, (v) => t.grades[v])}
      <Text style={s.body}>{t.learned(Math.round((prefs.walker.factor - 1) * 100))}</Text>
      {prefs.walker.factor !== 1 && (
        <Button label={t.resetLearned} onPress={() => onChange({ ...prefs, walker: { ...prefs.walker, factor: 1 } })} />
      )}
    </Screen>
  );
}
