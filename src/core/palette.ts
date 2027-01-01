/** The app's colours. Pure data, so the contrast of every text pairing can be tested. */
export const day = {
  sheet: '#F5F3EC', card: '#FAF9F4', sand: '#EDE9DE', beige: '#E3D2B4', beigePressed: '#D0C1A6',
  line: '#E0DBCE', hairline: '#EDEBE5', ink: '#1C1A18', soft: '#59544B',
  action: '#4F6814', actionPressed: '#404823', actionSubtle: '#E7E8D1', onAction: '#F5F3EC',
  accent: '#EE6B17', accentSubtle: '#FCE1D1',
  danger: '#B53521', onDanger: '#FAF9F4', dangerSoft: '#F6E0DB', dangerInk: '#7A2316',
  warn: '#D97706', warnSoft: '#FAEBD3', warnInk: '#6B3A02', water: '#1971C2', okSoft: '#E7E8D1',
};

export type Palette = typeof day;

/** Olive, for evenings in the tent. */
export const dark: Palette = {
  sheet: '#191C10', card: '#262B17', sand: '#343B1F', beige: '#3F4727', beigePressed: '#4A542B',
  line: '#4A542B', hairline: '#343B1F', ink: '#F5F3EC', soft: '#C4BFAE',
  action: '#B8D957', actionPressed: '#9DBC44', actionSubtle: '#37421C', onAction: '#191C10',
  accent: '#EE6B17', accentSubtle: '#4A2A12',
  danger: '#C2402B', onDanger: '#FAF9F4', dangerSoft: '#3B1A14', dangerInk: '#FFD0C7',
  warn: '#F59E0B', warnSoft: '#3A2A0C', warnInk: '#FFE2A8', water: '#5AAEF0', okSoft: '#2E3818',
};

/** Black pixels are switched off on OLED. Used only by the ultra power saver. */
export const ultra: Palette = {
  sheet: '#000000', card: '#11120E', sand: '#11120E', beige: '#11120E', beigePressed: '#2A2D22',
  line: '#2A2D22', hairline: '#2A2D22', ink: '#F5F3EC', soft: '#C4BFAE',
  action: '#F59E0B', actionPressed: '#C77F08', actionSubtle: '#11120E', onAction: '#000000',
  accent: '#F59E0B', accentSubtle: '#11120E',
  danger: '#E04F3E', onDanger: '#000000', dangerSoft: '#11120E', dangerInk: '#FF9B8F',
  warn: '#F59E0B', warnSoft: '#11120E', warnInk: '#F59E0B', water: '#5AAEF0', okSoft: '#11120E',
};

/** Red on black, for reading your position out in the dark without losing your night vision. */
export const redNight = { ground: '#000000', ink: '#FF3B30' } as const;
