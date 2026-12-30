import { describe, expect, it } from 'vitest';
import { T0 } from '../testFixtures';
import type { MotionSample } from '../types';
import { motionStillFrom } from './sensor';

/** Readings every 100 ms from T0 with the given magnitude function. */
function readings(count: number, magnitude: (i: number) => number): MotionSample[] {
  return Array.from({ length: count }, (_, i) => ({
    logId: 'L',
    seq: i,
    t: T0 + i * 100,
    x: 0,
    y: 0,
    z: magnitude(i),
  }));
}

describe('accelerometer check for stops (REQ-CLN-10)', () => {
  it('judges a span with a steady magnitude as still', () => {
    const still = motionStillFrom(readings(100, () => 9.81));
    expect(still(T0, T0 + 9_900)).toBe(true);
  });

  it('judges a span with a shaking magnitude as moving', () => {
    const still = motionStillFrom(readings(100, (i) => 9.81 + (i % 2 === 0 ? 3 : -3)));
    expect(still(T0, T0 + 9_900)).toBe(false);
  });

  it('answers null when there are too few readings in the span', () => {
    const still = motionStillFrom(readings(100, () => 9.81));
    expect(still(T0 + 50_000, T0 + 50_200)).toBeNull();
  });

  it('answers null when there is no motion data at all, as with the screen off', () => {
    expect(motionStillFrom([])(T0, T0 + 60_000)).toBeNull();
  });

  it('skips readings that are missing an axis', () => {
    const samples = readings(100, () => 9.81).map((s, i) => (i % 2 === 0 ? { ...s, z: null } : s));
    expect(motionStillFrom(samples)(T0, T0 + 9_900)).toBe(true);
  });
});
