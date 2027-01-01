import { describe, expect, it } from 'vitest';
import { pickLanguage } from './language';

describe('app language', () => {
  it('keeps the chosen language whatever the phone uses', () => {
    expect(pickLanguage('en', 'he')).toBe('en');
    expect(pickLanguage('he', 'en')).toBe('he');
  });

  it('follows the phone until one is chosen', () => {
    expect(pickLanguage(null, 'he')).toBe('he');
    expect(pickLanguage(null, 'iw')).toBe('he');
    expect(pickLanguage(null, 'ru')).toBe('en');
    expect(pickLanguage(null, null)).toBe('en');
  });
});
