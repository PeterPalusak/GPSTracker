import { describe, expect, it } from 'vitest';
import { METRES_PER_DEG_LAT, T0 } from '../testFixtures';
import type { Fix } from '../types';
import { ProvisionalGate } from './provisional';

function at(t: number, north: number, extra: Partial<Fix> = {}): Fix {
  return {
    logId: 'L', seq: 0, t, lat: 48 + north / METRES_PER_DEG_LAT, lon: 17,
    alt: null, acc: 5, spd: null, hdg: null, ...extra,
  };
}

describe('provisional gate for the live panel (plan §3.2)', () => {
  it('accepts a steady drive at car speed', () => {
    const gate = new ProvisionalGate('car');
    const results = Array.from({ length: 60 }, (_, i) => gate.accept(at(T0 + i * 1000, i * 33)));
    expect(results.every(Boolean)).toBe(true);
  });

  it('rejects a fix with accuracy above 30 m, and a network fix', () => {
    const gate = new ProvisionalGate('car');
    expect(gate.accept(at(T0, 0, { acc: 31 }))).toBe(false);
    expect(gate.accept(at(T0, 0, { provider: 'network' }))).toBe(false);
  });

  it('rejects a far-off fix that the last accepted fix cannot reach', () => {
    const gate = new ProvisionalGate('car');
    expect(gate.accept(at(T0, 0))).toBe(true);
    expect(gate.accept(at(T0 + 1000, 1000))).toBe(false);
    expect(gate.accept(at(T0 + 2000, 10))).toBe(true);
  });
});
