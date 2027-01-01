import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PanResponder, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DETENTS, nextDetent } from '../src/core/sheet';
import { t } from '../src/i18n';
import { C, SHADOW } from './theme';

/** The drawer under the map, for planning and walking. Swipe or tap the handle to go between peek, half and full height. */
export function PlanSheet({ children, onFull, initial = 1 }: {
  children: ReactNode;
  /** At full height the map is only a strip, so what floats over it should go. */
  onFull?: (full: boolean) => void;
  initial?: number;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [detent, setDetent] = useState(initial);
  useEffect(() => {
    onFull?.(detent === DETENTS.length - 1);
    return () => onFull?.(false);
  }, [detent, onFull]);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderRelease: (_, g) => setDetent((old) => nextDetent(old, g.dy)),
  })).current;
  return (
    <View style={[{
      height: height * DETENTS[detent], backgroundColor: C.sheet, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    }, SHADOW]}>
      <View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel={t.resizePanel}
        accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => setDetent((old) => nextDetent(old, 0))}
        style={{ height: 28, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: C.line }} />
      </View>
      <ScrollView bounces={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: insets.bottom + 16 }}>
        {children}
      </ScrollView>
    </View>
  );
}
