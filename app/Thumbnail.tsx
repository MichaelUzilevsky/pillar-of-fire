import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { LngLat } from '../src/core/geo';
import { thumbnailPath } from '../src/core/thumbnail';
import { C, RADIUS } from './theme';

const SIZE = 84;

/** The route's shape with its start marked. A map, so never mirrored in Hebrew. */
export function Thumbnail({ line }: { line: LngLat[] }) {
  const d = useMemo(() => thumbnailPath(line, SIZE, SIZE, 10), [line]);
  const start = d.slice(1).split('L')[0].split(',').map(Number);
  return (
    <View style={{ width: SIZE, height: SIZE, borderRadius: RADIUS.control, backgroundColor: C.sand, direction: 'ltr' }}>
      {!!d && (
        <Svg width={SIZE} height={SIZE}>
          <Path d={d} stroke={C.action} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={start[0]} cy={start[1]} r={4} fill={C.accent} />
        </Svg>
      )}
    </View>
  );
}
