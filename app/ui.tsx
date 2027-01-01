import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Level } from '../src/core/difficulty';
import { redNight } from '../src/core/palette';
import { t } from '../src/i18n';
import { F, optical } from './fonts';
import { Icon } from './icons';
import { C, RADIUS, SHADOW } from './theme';

export { C };

/** Press handlers for a button that must be held. It acts as the finger lifts. */
export function useHold(action: (() => void) | undefined) {
  const [armed, setArmed] = useState(false);
  const props = action && {
    onLongPress: () => setArmed(true),
    onPressOut: () => {
      if (!armed) return;
      setArmed(false);
      action();
    },
    delayLongPress: 800,
    // A screen reader has no long press, so its activate does the same.
    accessibilityActions: [{ name: 'activate' }],
    onAccessibilityAction: action,
  };
  return { armed, props };
}

export function Button(p: {
  label: string; onPress: () => void;
  /** `night` is a red outline on black, for the emergency card in the dark. */
  kind?: 'main' | 'plain' | 'danger' | 'night'; disabled?: boolean; busy?: boolean;
  /** Only as wide as its label, rather than sharing out the row. */
  compact?: boolean;
  /** Read aloud instead of the label, when the label is only a sign. */
  accessibilityLabel?: string;
  /** The press must be held, for things a brush of the hand must not do. The label shows once it has
   *  been held long enough, and it acts as the finger lifts: acting any sooner can change what is
   *  under the finger, and the lift then presses that too. */
  hold?: string;
}) {
  const held = useHold(p.hold ? p.onPress : undefined);
  const kind = p.kind ?? 'plain';
  const ground = { main: C.action, plain: C.beige, danger: C.danger, night: redNight.ground }[kind];
  const pressedGround = { main: C.actionPressed, plain: C.beigePressed, danger: C.dangerInk, night: '#330000' }[kind];
  const ink = { main: C.onAction, plain: C.ink, danger: C.onDanger, night: redNight.ink }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.accessibilityLabel}
      accessibilityState={{ disabled: !!p.disabled }}
      disabled={p.disabled || p.busy}
      onPress={p.hold ? undefined : p.onPress}
      {...held.props}
      style={({ pressed }) => [
        s.button, { backgroundColor: pressed ? pressedGround : ground }, p.disabled && { opacity: 0.45 },
        p.compact && s.compact,
        kind === 'night' && { borderWidth: 1, borderColor: redNight.ink },
      ]}
    >
      {p.busy ? <ActivityIndicator color={ink} />
        : <Text style={[s.buttonText, { textAlign: 'center', color: ink }]}>{held.armed ? p.hold : p.label}</Text>}
    </Pressable>
  );
}

/** One choice of several, all visible at once. */
export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label?: string; value: T; options: readonly (readonly [T, string])[]; onChange: (next: T) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={s.caption}>{label}</Text>}
      <View style={s.segments}>
        {options.map(([option, name]) => {
          const on = option === value;
          return (
            <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: on }}
              onPress={() => onChange(option)} style={[s.segment, on && { backgroundColor: C.action }]}>
              <Text style={[s.buttonText, { textAlign: 'center' }, on && { color: C.onAction }]}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A row that opens something else. */
export function LinkRow({ label, detail, onPress }: { label: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [s.linkRow, pressed && { backgroundColor: C.sand }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.buttonText}>{label}</Text>
        {detail ? <Text style={s.caption}>{detail}</Text> : null}
      </View>
      <Icon name="chevron" colour={C.soft} size={18} />
    </Pressable>
  );
}

export function Stat({ label, value, colour }: { label: string; value: string; colour?: string }) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[s.statValue, colour !== undefined && { color: colour }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

/** A short label in a coloured outline. */
export function Pill({ label, colour }: { label: string; colour: string }) {
  return (
    <View style={{ borderWidth: 2, borderColor: colour, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 2 }}>
      <Text style={s.buttonText}>{label}</Text>
    </View>
  );
}

export const LevelPill = ({ level }: { level: Level }) =>
  <Pill label={t.levels[level]} colour={{ easy: C.action, moderate: C.warn, hard: C.danger }[level]} />;

export type Tone = 'info' | 'danger' | 'warn' | 'ok';
const TONES = {
  info: [C.card, C.line, C.ink], danger: [C.dangerSoft, C.danger, C.dangerInk],
  warn: [C.warnSoft, C.warn, C.warnInk], ok: [C.okSoft, C.action, C.ink],
} as const;

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: Tone }) {
  const [backgroundColor, borderColor, color] = TONES[tone];
  return (
    <View style={[s.notice, { backgroundColor, borderColor }]}>
      <Text style={[s.body, { color }]}>{children}</Text>
    </View>
  );
}

/** Scrolling page content, used by tabs and full screens alike. */
export function Page({ title, onBack, backLabel = t.back, top = true, action, children }: {
  title: string; onBack?: () => void; backLabel?: string; top?: boolean; action?: ReactNode; children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.sheet }}
      contentContainerStyle={{ padding: 20, gap: 24, paddingTop: top ? insets.top + 12 : 20, paddingBottom: insets.bottom + 32 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={{ gap: 12 }}>
        {onBack && (
          <View style={[s.row, { justifyContent: 'space-between', alignItems: 'center' }]}>
            <Button compact label={backLabel} onPress={onBack} />
            {action}
          </View>
        )}
        <Text style={s.title} accessibilityRole="header">{title}</Text>
      </View>
      {children}
    </ScrollView>
  );
}

/** A full screen over everything else, with a Close button. */
export function Screen({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <Page title={title} onBack={onClose} backLabel={t.close} top={false}>{children}</Page>
    </Modal>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.heading} accessibilityRole="header">{title}</Text>
      <Card>{children}</Card>
    </View>
  );
}

/** A value changed in steps with minus and plus. */
export function Stepper({ label, value, onLess, onMore }: {
  label: string; value: string; onLess: () => void; onMore: () => void;
}) {
  const key = (sign: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${sign}`} onPress={onPress}
      style={({ pressed }) => [s.button, { flexGrow: 0, minWidth: 48, backgroundColor: pressed ? C.beigePressed : C.beige }]}>
      <Text style={s.buttonText}>{sign}</Text>
    </Pressable>
  );
  return (
    <View style={[s.row, { alignItems: 'center' }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.caption}>{label}</Text>
        <Text style={[s.buttonText, s.numbers]}>{value}</Text>
      </View>
      {key('−', onLess)}
      {key('+', onMore)}
    </View>
  );
}

export function Field(p: TextInputProps & { label: string }) {
  return (
    <TextInput {...p} accessibilityLabel={p.label} placeholder={p.placeholder ?? p.label} placeholderTextColor={C.soft}
      style={[s.input, p.style]} />
  );
}

export const s = StyleSheet.create({
  button: {
    minHeight: 48, minWidth: 48, paddingHorizontal: 16, borderRadius: RADIUS.card,
    alignItems: 'center', justifyContent: 'center', flexGrow: 1,
  },
  compact: { flexGrow: 0, alignSelf: 'flex-start' },
  buttonText: { fontFamily: F.bold, fontSize: optical(15), color: C.ink, textAlign: 'auto' },
  // Wraps, so two long labels stack instead of running off the screen.
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segments: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 4, borderRadius: RADIUS.card, backgroundColor: C.sand },
  segment: {
    flexGrow: 1, minHeight: 48, minWidth: 48, paddingHorizontal: 12, borderRadius: RADIUS.control,
    alignItems: 'center', justifyContent: 'center',
  },
  linkRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.hairline, backgroundColor: C.card, ...SHADOW,
  },
  card: {
    gap: 8, padding: 14, borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.hairline,
    backgroundColor: C.card, ...SHADOW,
  },
  stat: { flex: 1, backgroundColor: C.sand, borderRadius: RADIUS.control, paddingHorizontal: 8, paddingVertical: 8 },
  numbers: { fontFamily: F.number, fontVariant: ['tabular-nums'] },
  statValue: { fontFamily: F.display, fontSize: 19, color: C.ink, fontVariant: ['tabular-nums'], textAlign: 'auto' },
  statLabel: { fontFamily: F.body, fontSize: 12, color: C.soft, textAlign: 'auto' },
  body: { fontFamily: F.body, fontSize: 15, lineHeight: 22, color: C.ink, textAlign: 'auto' },
  caption: { fontFamily: F.body, fontSize: 13, color: C.soft, marginTop: 2, textAlign: 'auto' },
  title: { fontFamily: F.display, fontSize: 26, color: C.ink, textAlign: 'auto' },
  heading: { fontFamily: F.display, fontSize: 17, color: C.ink, textAlign: 'auto' },
  notice: { padding: 12, borderRadius: RADIUS.control, borderWidth: 1 },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.control, paddingHorizontal: 12,
    fontFamily: F.body, fontSize: 16, color: C.ink, backgroundColor: C.sand, textAlign: 'auto',
  },
});
