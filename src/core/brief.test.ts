import { describe, expect, it } from 'vitest';
import { thumbnailPath } from './thumbnail';
import { warningWindow } from './validity';

describe('warning valid hours', () => {
  it('reads the English sentence of the official feed', () => {
    expect(warningWindow('update: Yellow Warning of MOUNTAIN OBSCURATION in Negev Mountain on 01/01 from 02 until 06 LT.'))
      .toEqual({ day: '01/01', from: '02:00', until: '06:00' });
  });

  it('reads the Hebrew sentence', () => {
    expect(warningWindow('עדכון: אזהרה צהובה על ערפילי הרים בהר הנגב ב-01/01 מ-02 עד 06'))
      .toEqual({ day: '01/01', from: '02:00', until: '06:00' });
  });

  it('says nothing when the wording is different, so only the original text is shown', () => {
    expect(warningWindow('Red warning in the desert.')).toBeNull();
    expect(warningWindow('on 01/01 from 02 until 02/01 at 06')).toBeNull();
    expect(warningWindow('on 01/01 from 31 until 40')).toBeNull();
  });

  it('says nothing when there are several windows', () => {
    expect(warningWindow('on 01/01 from 02 until 06, and on 02/01 from 10 until 12')).toBeNull();
  });
});

describe('route thumbnail', () => {
  const numbers = (d: string) => d.split(/[ML]/).filter(Boolean).map((p) => p.split(',').map(Number));

  it('fits the route inside the box with north up', () => {
    const points = numbers(thumbnailPath([[35, 31], [35, 31.1]], 100, 80, 8));
    expect(points).toEqual([[50, 72], [50, 8]]);
  });

  it('keeps a long route short', () => {
    const line = Array.from({ length: 5000 }, (_, i) => [35 + i / 1e5, 31] as [number, number]);
    const points = numbers(thumbnailPath(line, 100, 80, 8));
    expect(points.length).toBeLessThanOrEqual(121);
    expect(points.at(-1)![0]).toBe(92);
  });

  it('is empty with nothing to draw', () => {
    expect(thumbnailPath([[35, 31]], 100, 80, 8)).toBe('');
  });
});
