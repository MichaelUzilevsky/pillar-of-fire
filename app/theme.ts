import { Appearance } from 'react-native';
import { dark, day } from '../src/core/palette';
import { loadPrefs } from '../src/data/prefs';

const chosen = loadPrefs().theme;
/** Decided when the app starts; changing the setting restarts the screens. */
export const isNight = chosen === 'night' || (chosen === 'auto' && Appearance.getColorScheme() === 'dark');

export const C = isNight ? dark : day;

export const RADIUS = { card: 16, control: 12, pill: 24 } as const;

/** Soft and warm, for things that float over the map or the page. */
export const SHADOW = {
  shadowColor: '#212512', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
} as const;
