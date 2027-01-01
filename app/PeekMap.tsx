import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { LngLat } from '../src/core/geo';
import { ultra as U } from '../src/core/palette';
import { peekDrawing } from '../src/core/peek';
import { t } from '../src/i18n';
import { F } from './fonts';
import { RADIUS } from './theme';
import type { WayBack } from './useWayBack';

/**
 * A still drawing in one colour in place of the map, which costs far more battery. A map, so never
 * mirrored in Hebrew.
 */
export function PeekMap({ line, here, back }: { line: LngLat[]; here: LngLat | null; back: WayBack | null }) {
  const [size, setSize] = useState(0);
  const drawing = useMemo(() => (here && size ? peekDrawing(line, here, back?.line ?? null, size) : null),
    [line, here, back, size]);
  const caption = { fontFamily: F.body, color: U.soft, fontSize: 15, textAlign: 'auto' } as const;
  return (
    <View style={{ gap: 6 }}>
      <View onLayout={(e) => setSize(e.nativeEvent.layout.width)}
        style={{ aspectRatio: 1, direction: 'ltr', borderWidth: 1, borderColor: U.line, borderRadius: RADIUS.card, overflow: 'hidden' }}>
        {drawing && (
          <Svg width={size} height={size}>
            <Path d={drawing.route} stroke={U.accent} strokeWidth={4} fill="none" strokeLinejoin="round" />
            {!!drawing.back && <Path d={drawing.back} stroke={U.accent} strokeWidth={3} strokeDasharray="3 9" fill="none" />}
            <Circle cx={size / 2} cy={size / 2} r={9} fill={U.sheet} stroke={U.accent} strokeWidth={4} />
            <Path d={`M16,${size - 20}h${size / 4}`} stroke={U.soft} strokeWidth={3} />
          </Svg>
        )}
      </View>
      <Text style={caption}>
        {drawing ? `${t.northUp} · ${t.barIs(t.metres(drawing.radius / 2))}` : t.waitingGps}
      </Text>
      {back && !back.trail && <Text style={{ ...caption, color: U.warn }}>{t.straightBack}</Text>}
    </View>
  );
}
