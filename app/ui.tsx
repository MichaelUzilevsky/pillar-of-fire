import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { COLOURS } from '../map-style/style';
import { heightAt, type Profile } from '../src/core/elevation';
import { t } from '../src/i18n';

export const C = {
  card: '#fbfaf5', ink: COLOURS.ink, soft: '#5f6b64', line: '#dcd8ca', action: '#1f5f46',
  danger: '#b3261e', dangerSoft: '#fbe9e7', route: COLOURS.route,
};

export function Button(p: {
  label: string; onPress: () => void; kind?: 'main' | 'plain' | 'danger'; disabled?: boolean; busy?: boolean;
}) {
  const kind = p.kind ?? 'plain';
  const filled = kind !== 'plain';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={p.disabled || p.busy}
      onPress={p.onPress}
      style={({ pressed }) => [
        s.button,
        filled && { backgroundColor: kind === 'danger' ? C.danger : C.action, borderColor: 'transparent' },
        (pressed || p.disabled) && { opacity: 0.5 },
      ]}
    >
      {p.busy ? <ActivityIndicator color={filled ? '#fff' : C.ink} /> : (
        <Text style={[s.buttonText, { textAlign: 'center' }, filled && { color: '#fff' }]}>{p.label}</Text>
      )}
    </Pressable>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

export function Notice({ children, danger }: { children: ReactNode; danger?: boolean }) {
  return (
    <View style={[s.notice, danger && { backgroundColor: C.dangerSoft, borderColor: C.danger }]}>
      <Text style={[s.body, danger && { color: '#7a1712' }]}>{children}</Text>
    </View>
  );
}

/** A full screen over the map, with a Close button. */
export function Screen({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView
        style={{ flex: 1, backgroundColor: C.card }}
        contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={{ gap: 12 }}>
          {/* A row, so the button's flexGrow acts on width and not height. */}
          <View style={{ flexDirection: 'row', alignSelf: 'flex-start' }}><Button label={t.close} onPress={onClose} /></View>
          <Text style={s.title} accessibilityRole="header">{title}</Text>
        </View>
        {children}
      </ScrollView>
    </Modal>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.heading} accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

/** A value changed in steps with minus and plus. */
export function Stepper({ label, value, onLess, onMore, less = '−', more = '+' }: {
  label: string; value: string; onLess: () => void; onMore: () => void; less?: string; more?: string;
}) {
  const key = (sign: string, name: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${name}`} onPress={onPress}
      style={({ pressed }) => [s.button, { flexGrow: 0, minWidth: 48 }, pressed && { opacity: 0.5 }]}>
      <Text style={s.buttonText}>{sign}</Text>
    </Pressable>
  );
  return (
    <View style={[s.row, { alignItems: 'center' }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.caption}>{label}</Text>
        <Text style={s.buttonText}>{value}</Text>
      </View>
      {key(less, '−', onLess)}
      {key(more, '+', onMore)}
    </View>
  );
}

const H = 84;

/** Elevation profile. Slide a finger along it to see where each height is on the map. */
export function ProfileChart({ profile, at, onScrub }: {
  profile: Profile; at?: number; onScrub?: (along: number | null) => void;
}) {
  const [width, setWidth] = useState(0);
  const [touch, setTouch] = useState<number | null>(null);
  const total = profile.at[profile.at.length - 1] || 1;
  const low = profile.height.reduce((a, b) => Math.min(a, b), Infinity);
  const high = profile.height.reduce((a, b) => Math.max(a, b), -Infinity);
  const range = Math.max(50, high - low); // a flat walk should look flat
  const x = (d: number) => (d / total) * width;
  const y = (h: number) => H - 6 - ((h - low) / range) * (H - 16);
  const step = Math.max(1, Math.floor(profile.at.length / 300));
  const path = profile.at
    .map((d, i) => [d, profile.height[i], i] as const)
    .filter(([, , i]) => i % step === 0 || i === profile.at.length - 1)
    .map(([d, h], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)},${y(h).toFixed(1)}`)
    .join('');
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
  return (
    <View>
      <View
        style={{ height: H, direction: 'ltr' }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !!onScrub}
        onMoveShouldSetResponder={() => !!onScrub}
        onResponderGrant={(e) => scrub(e.nativeEvent.locationX)}
        onResponderMove={(e) => scrub(e.nativeEvent.locationX)}
        onResponderRelease={release}
        onResponderTerminate={release}
        accessible
        accessibilityLabel={t.highLow(t.metres(high), t.metres(low))}
      >
        {width > 0 && (
          <Svg width={width} height={H} pointerEvents="none">
            <Path d={`${path}L${width},${H}L0,${H}Z`} fill={C.route} fillOpacity={0.13} />
            <Path d={path} stroke={C.route} strokeWidth={2} fill="none" strokeLinejoin="round" />
            {mark !== null && (
              <>
                <Line x1={x(mark)} x2={x(mark)} y1={0} y2={H} stroke={C.ink} strokeWidth={1} />
                <Circle cx={x(mark)} cy={y(heightAt(profile, mark))} r={4.5} fill={C.ink} />
              </>
            )}
          </Svg>
        )}
      </View>
      <Text style={s.caption}>
        {touch === null
          ? t.highLow(t.metres(high), t.metres(low))
          : `${t.km(touch)}  ·  ${t.metres(heightAt(profile, touch))}`}
      </Text>
    </View>
  );
}

export const s = StyleSheet.create({
  button: {
    minHeight: 48, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: C.line,
    backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', flexGrow: 1,
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: C.ink },
  row: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1 },
  statValue: { fontSize: 21, fontWeight: '700', color: C.ink, fontVariant: ['tabular-nums'], textAlign: 'auto' },
  statLabel: { fontSize: 13, color: C.soft },
  body: { fontSize: 15, lineHeight: 21, color: C.ink },
  caption: { fontSize: 13, color: C.soft, marginTop: 2 },
  title: { fontSize: 24, fontWeight: '700', color: C.ink },
  heading: { fontSize: 17, fontWeight: '700', color: C.ink },
  notice: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: '#f2efe2' },
});
