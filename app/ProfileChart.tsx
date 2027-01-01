import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { gradeAt, gradeClass, heightAt, type Grade, type Profile } from '../src/core/elevation';
import { t } from '../src/i18n';
import { C } from './theme';
import { s } from './ui';

const H = 104;
/** Room under the curve for the pins. */
const FOOT = 14;
const GRADE_COLOURS: Record<Grade, string> = { gentle: C.action, steep: C.warn, 'very-steep': C.danger };

export type ProfilePin = { along: number; kind: 'sure' | 'unsure' | 'camp' };

function Pin({ x, y, kind }: { x: number; y: number; kind: ProfilePin['kind'] }) {
  if (kind === 'camp') return <Path d={`M${x},${y - 5}L${x + 5},${y + 4}L${x - 5},${y + 4}Z`} fill={C.action} stroke={C.card} />;
  return <Circle cx={x} cy={y} r={4} strokeWidth={2} stroke={C.water} fill={kind === 'sure' ? C.water : C.card} />;
}

/**
 * Elevation profile, always left to right, coloured by steepness. Slide a finger along it to see
 * each place on the map; `describe` adds what is known about that spot.
 */
export function ProfileChart({ profile, at, pins = [], dividers = [], onScrub, describe }: {
  profile: Profile; at?: number; pins?: ProfilePin[]; dividers?: number[];
  onScrub?: (along: number | null) => void; describe?: (along: number) => string;
}) {
  const [width, setWidth] = useState(0);
  const [touch, setTouch] = useState<number | null>(null);
  const total = profile.at[profile.at.length - 1] || 1;
  const low = profile.height.reduce((a, b) => Math.min(a, b), Infinity);
  const high = profile.height.reduce((a, b) => Math.max(a, b), -Infinity);
  const range = Math.max(50, high - low); // a flat walk should look flat
  const x = (d: number) => (d / total) * width;
  const y = (h: number) => H - FOOT - 6 - ((h - low) / range) * (H - FOOT - 16);
  const step = Math.max(1, Math.floor(profile.at.length / 300));
  const points = profile.at
    .map((d, i) => [d, profile.height[i], i] as const)
    .filter(([, , i]) => i % step === 0 || i === profile.at.length - 1);
  const move = ([d, h]: readonly [number, number, number], i: number) => `${i ? 'L' : 'M'}${x(d).toFixed(1)},${y(h).toFixed(1)}`;
  const area = points.map(move).join('');
  // One path per colour: every piece of that steepness, each starting where it begins.
  const byGrade: Record<Grade, string> = { gentle: '', steep: '', 'very-steep': '' };
  points.slice(1).forEach(([d, h], i) => {
    const [from, height] = points[i];
    byGrade[gradeClass(gradeAt(profile, (from + d) / 2))] +=
      `M${x(from).toFixed(1)},${y(height).toFixed(1)}L${x(d).toFixed(1)},${y(h).toFixed(1)}`;
  });
  const mark = touch ?? at ?? null;
  const scrub = (px: number) => {
    const along = Math.max(0, Math.min(total, (px / (width || 1)) * total));
    setTouch(along);
    onScrub?.(along);
  };
  const release = () => {
    setTouch(null);
    onScrub?.(null);
  };
  const summary = t.highLow(t.metres(high), t.metres(low));
  return (
    <View>
      <View
        style={{ height: H, direction: 'ltr' }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !!onScrub}
        onMoveShouldSetResponder={() => !!onScrub}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => scrub(e.nativeEvent.locationX)}
        onResponderMove={(e) => scrub(e.nativeEvent.locationX)}
        onResponderRelease={release}
        onResponderTerminate={release}
        accessible
        accessibilityLabel={summary}
      >
        {width > 0 && (
          <Svg width={width} height={H} pointerEvents="none">
            <Path d={`${area}L${width},${H - FOOT}L0,${H - FOOT}Z`} fill={C.action} fillOpacity={0.12} />
            {(Object.keys(byGrade) as Grade[]).map((grade) => (byGrade[grade]
              ? <Path key={grade} d={byGrade[grade]} stroke={GRADE_COLOURS[grade]} strokeWidth={2.5} fill="none" strokeLinecap="round" />
              : null))}
            {dividers.map((d) => <Line key={d} x1={x(d)} x2={x(d)} y1={0} y2={H - FOOT} stroke={C.soft} strokeDasharray="3 3" />)}
            {pins.map((pin, i) => <Pin key={i} x={Math.max(5, Math.min(width - 5, x(pin.along)))} y={H - 6} kind={pin.kind} />)}
            {mark !== null && (
              <>
                <Line x1={x(mark)} x2={x(mark)} y1={0} y2={H - FOOT} stroke={C.accent} strokeWidth={1.5} />
                <Circle cx={x(mark)} cy={y(heightAt(profile, mark))} r={5} fill={C.accent} stroke={C.card} strokeWidth={2} />
              </>
            )}
          </Svg>
        )}
      </View>
      <Text style={[s.caption, s.numbers]}>
        {touch === null ? summary
          : describe?.(touch) ?? t.scrubLine(t.km(touch), t.metres(heightAt(profile, touch)), Math.round(gradeAt(profile, touch)), '')}
      </Text>
      <Text style={s.caption}>{t.estimate}</Text>
    </View>
  );
}
