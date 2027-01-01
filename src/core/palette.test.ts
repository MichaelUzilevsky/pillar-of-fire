import { describe, expect, it } from 'vitest';
import { dark, day, redNight, ultra, type Palette } from './palette';
import { DEFAULT_PREFS, RANGES, WATER_PRESETS } from './prefs';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

const PAIRS: [keyof Palette, keyof Palette][] = [
  ['ink', 'sheet'], ['ink', 'card'], ['ink', 'sand'], ['ink', 'beige'], ['ink', 'actionSubtle'],
  ['soft', 'sheet'], ['soft', 'card'], ['soft', 'sand'], ['onAction', 'action'], ['onDanger', 'danger'],
  ['dangerInk', 'dangerSoft'], ['warnInk', 'warnSoft'], ['ink', 'okSoft'],
];

describe.each([['daylight', day], ['olive dark', dark], ['ultra', ultra]])('%s palette', (_, palette) => {
  it.each(PAIRS)('%s is readable on %s', (text, ground) => {
    expect(contrast(palette[text], palette[ground])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('design rules', () => {
  it('never uses pure white as a daylight ground', () => {
    for (const key of ['sheet', 'card', 'sand'] as const) expect(day[key].toLowerCase()).not.toBe('#ffffff');
  });

  it('keeps the red night card readable', () => {
    expect(contrast(redNight.ink, redNight.ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the ultra ground pure black', () => {
    expect(ultra.sheet).toBe('#000000');
  });

  it('offers the three seasonal water rates, with spring as the default', () => {
    expect(WATER_PRESETS).toEqual([0.5, 0.7, 1]);
    expect(DEFAULT_PREFS.litresPerHour).toBe(0.7);
    for (const rate of WATER_PRESETS) {
      const steps = (rate - RANGES.litresPerHour.min) / RANGES.litresPerHour.step;
      expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-9);
    }
  });
});
