import { describe, expect, it } from 'vitest';
import type { LngLat } from './geo';
import { peekDrawing } from './peek';
import { batteryRate } from './summary';

const M = 1 / 111_195;
const north = (m: number): LngLat => [35.5, 31.5 + m * M];
const ends = (d: string) => d.slice(1).split('L').map((p) => p.split(',').map(Number));

describe('peek drawing', () => {
  it('puts you in the middle with north up', () => {
    const drawing = peekDrawing([north(0), north(200)], north(0), null, 200);
    expect(drawing.radius).toBe(400);
    expect(ends(drawing.route)).toEqual([[100, 100], [100, 50]]);
    expect(drawing.back).toBe('');
  });

  it('widens until a route you have left is in view', () => {
    const drawing = peekDrawing([north(1000), north(1100)], north(0), [north(0), north(1000)], 200);
    expect(drawing.radius).toBe(1400);
    const [, [, y]] = ends(drawing.back);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(100);
  });
});

describe('battery rate', () => {
  it('is measured over at least half an hour', () => {
    expect(batteryRate(0.9, 0.8, 60)).toBeCloseTo(10);
    expect(batteryRate(0.9, 0.8, 29)).toBeNull();
  });

  it('is unknown while charging, unchanged or unreadable', () => {
    expect(batteryRate(0.5, 0.6, 60)).toBeNull();
    expect(batteryRate(0.5, 0.5, 60)).toBeNull();
    expect(batteryRate(null, 0.5, 60)).toBeNull();
  });
});
