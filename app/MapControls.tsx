import { Pressable, View } from 'react-native';
import { Icon, type IconName } from './icons';
import { C, SHADOW } from './theme';

export function RoundButton({ icon, label, on, onPress }: { icon: IconName; label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} onPress={onPress}
      style={({ pressed }) => [{
        width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? C.sand : C.card, borderWidth: 1, borderColor: on ? C.action : C.hairline,
      }, SHADOW]}>
      <Icon name={icon} colour={on ? C.action : C.ink} size={22} />
    </Pressable>
  );
}

/** Zoom buttons, for gloves and wet screens. Anything else passed in sits under them. */
export function MapControls({ zoomIn, zoomOut, labels, children }: {
  zoomIn: () => void; zoomOut: () => void; labels: { in: string; out: string }; children?: React.ReactNode;
}) {
  return (
    <View pointerEvents="box-none" style={{ alignItems: 'flex-end', gap: 8 }}>
      <RoundButton icon="plus" label={labels.in} onPress={zoomIn} />
      <RoundButton icon="minus" label={labels.out} onPress={zoomOut} />
      {children}
    </View>
  );
}
