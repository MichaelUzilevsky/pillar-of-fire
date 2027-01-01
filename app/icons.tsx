import { I18nManager } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const PATHS = {
  map: 'M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z M9 4v13.5 M15 6.5V20',
  treks: 'M7 3h10a1 1 0 0 1 1 1v17l-6-4-6 4V4a1 1 0 0 1 1-1z',
  offline: 'M12 3v11 M7.5 10l4.5 4.5L16.5 10 M4 17v3h16v-3',
  settings: 'M4 7h9 M17 7h3 M15 4.5v5 M4 17h3 M11 17h9 M9 14.5v5',
  chevron: 'M9 5l7 7-7 7',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  locate: 'M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10',
  heading: 'M12 3l7 17-7-4-7 4z',
  north: 'M7 19V5l10 14V5',
  layers: 'M12 3l9 5-9 5-9-5z M3 12.5l9 5 9-5 M3 16.5l9 5 9-5',
} as const;

export type IconName = keyof typeof PATHS;

/** Line icons drawn here, so no icon font has to be shipped. A chevron points the way the language reads. */
export function Icon({ name, colour, size = 24 }: { name: IconName; colour: string; size?: number }) {
  const mirrored = name === 'chevron' && I18nManager.isRTL;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={mirrored ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Path d={PATHS[name]} stroke={colour} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
