import { View } from 'react-native';
import type { Mark } from '../src/core/water';
import { t } from '../src/i18n';
import { C } from './theme';

/** Sources along the route, always left to right: solid ones are counted, hollow ones are not. */
export function WaterBar({ total, marks }: { total: number; marks: Mark[] }) {
  return (
    <View style={{ height: 24, direction: 'ltr', justifyContent: 'center' }} accessibilityLabel={t.waterBar}>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line }} />
      {marks.map((mark, i) => (
        <View key={i} style={{
          position: 'absolute', left: `${total ? Math.min(97, (mark.along / total) * 100) : 0}%`,
          width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: C.water,
          backgroundColor: mark.sure ? C.water : C.sheet,
        }} />
      ))}
    </View>
  );
}
