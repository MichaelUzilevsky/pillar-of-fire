import { describe, expect, it } from 'vitest';
import { scaleBar } from './scale';

describe('map scale bar', () => {
  it('only ever shows 1, 2 or 5 times a power of ten', () => {
    for (let zoom = 5; zoom <= 20; zoom += 0.1) {
      const { metres, width } = scaleBar(zoom, 31.5, 120);
      const lead = metres / 10 ** Math.floor(Math.log10(metres));
      expect([1, 2, 5]).toContain(Math.round(lead));
      expect(width).toBeLessThanOrEqual(120);
      expect(width).toBeGreaterThan(120 / 2.6);
    }
  });

  it('halves the ground covered for each zoom level', () => {
    const perPoint = (zoom: number) => { const b = scaleBar(zoom, 0, 120); return b.metres / b.width; };
    expect(perPoint(10)).toBeCloseTo(78_271.5 / 2 ** 10, 3);
    expect(perPoint(11)).toBeCloseTo(perPoint(10) / 2, 3);
  });
});
