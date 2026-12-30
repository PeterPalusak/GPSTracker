import { describe, expect, it } from 'vitest';
import { T0 } from './testFixtures';
import { segmentNumbers, splitSegments } from './segments';

const fixAt = (t: number) => ({ t });

describe('segments of a track (REQ-CLN-12, REQ-EXP-24)', () => {
  it('starts a new segment at a gap over 60 s, and not at 60 s exactly', () => {
    const fixes = [fixAt(T0), fixAt(T0 + 1000), fixAt(T0 + 61_000), fixAt(T0 + 122_000), fixAt(T0 + 222_000)];
    expect(segmentNumbers(fixes)).toEqual([0, 0, 0, 1, 2]);
  });

  it('starts a new segment at a pause, even a short one (D-S8)', () => {
    const fixes = [fixAt(T0), fixAt(T0 + 1000), fixAt(T0 + 3000)];
    const pauses = [{ from: T0 + 1500, to: T0 + 2500 }];
    expect(segmentNumbers(fixes, pauses)).toEqual([0, 0, 1]);
  });

  it('splits records into segments without losing any', () => {
    const fixes = [fixAt(T0), fixAt(T0 + 1000), fixAt(T0 + 200_000), fixAt(T0 + 201_000)];
    const parts = splitSegments(fixes);
    expect(parts.map((p) => p.length)).toEqual([2, 2]);
    expect(parts.flat()).toEqual(fixes);
  });

  it('gives an empty list for no records', () => {
    expect(splitSegments([])).toEqual([]);
  });
});
