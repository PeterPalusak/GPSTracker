import { describe, expect, it } from 'vitest';
import { T0 } from '../testFixtures';
import type { Fix } from '../types';
import { clean, type CleaningInput } from './clean';

const M_PER_DEG_LAT = 111_194.9;
const LAT0 = 48;
const LON0 = 17;
const LON_SCALE = M_PER_DEG_LAT * Math.cos((LAT0 * Math.PI) / 180);

/** A fix `north` and `east` metres from the origin at time `t`. */
function at(seq: number, t: number, north = 0, east = 0, extra: Partial<Fix> = {}): Fix {
  return {
    logId: 'L',
    seq,
    t,
    lat: LAT0 + north / M_PER_DEG_LAT,
    lon: LON0 + east / LON_SCALE,
    alt: null,
    acc: 5,
    spd: null,
    hdg: null,
    ...extra,
  };
}

/** Fixes one second apart, at `metresPerSecond` north of the origin. */
function ride(count: number, metresPerSecond: number, startT = T0): Fix[] {
  return Array.from({ length: count }, (_, i) => at(i, startT + i * 1000, i * metresPerSecond));
}

function run(fixes: Fix[], extra: Partial<CleaningInput> = {}) {
  return clean({ fixes, pauses: [], activity: 'car', ...extra });
}

const flagsOf = (result: ReturnType<typeof clean>, i: number) => result.flags[i];

describe('cleaning never changes a stored fix (REQ-CLN-1)', () => {
  it('returns flags and leaves the input untouched', () => {
    const fixes = [at(0, T0, 0, 0, { acc: 80 }), at(1, T0 + 1000, 10)];
    const before = JSON.parse(JSON.stringify(fixes));
    run(fixes);
    expect(fixes).toEqual(before);
  });
});

describe('accuracy gate (REQ-CLN-3)', () => {
  it('excludes a fix whose accuracy is above 30 m', () => {
    const result = run([at(0, T0), at(1, T0 + 1000, 0, 0, { acc: 31 }), at(2, T0 + 2000)]);
    expect(flagsOf(result, 1)).toEqual(['ACC_HIGH']);
    expect(result.accepted).toEqual([true, false, true]);
  });

  it('keeps a fix at exactly 30 m, and does not judge a fix with no accuracy', () => {
    const result = run([at(0, T0, 0, 0, { acc: 30 }), at(1, T0 + 1000, 10, 0, { acc: null })]);
    expect(result.accepted).toEqual([true, true]);
  });
});

describe('source filter (REQ-CLN-5)', () => {
  it('flags a network-provided fix as SRC_NON_GNSS', () => {
    const result = run([at(0, T0, 0, 0, { provider: 'network' })]);
    expect(flagsOf(result, 0)).toEqual(['SRC_NON_GNSS']);
  });

  it('flags a fix with fewer than 4 satellites as SAT_LOW, and not one with no count', () => {
    const result = run([at(0, T0, 0, 0, { satellites: 3 }), at(1, T0 + 1000, 1, 0, { satellites: null })]);
    expect(flagsOf(result, 0)).toEqual(['SAT_LOW']);
    expect(flagsOf(result, 1)).toEqual([]);
  });
});

describe('jitter over short gaps (§12 acceptance)', () => {
  it('does not exclude ±5 m jitter between fixes a second apart while moving slowly', () => {
    const fixes = Array.from({ length: 60 }, (_, i) =>
      at(i, T0 + i * 1000, i * 1.4 + (i % 3) * 5 - 5, (i % 2) * 5),
    );
    const result = run(fixes, { activity: 'walking' });
    expect(result.accepted.every(Boolean)).toBe(true);
  });
});

describe('stale positions (REQ-CLN-9)', () => {
  it('flags three identical fixes spanning at least 10 s', () => {
    const fixes = [at(0, T0, 50), at(1, T0 + 5000, 50), at(2, T0 + 10_000, 50), at(3, T0 + 15_000, 60)];
    const result = run(fixes);
    expect(flagsOf(result, 0)).toEqual(['STALE']);
    expect(flagsOf(result, 1)).toEqual(['STALE']);
    expect(flagsOf(result, 2)).toEqual(['STALE']);
    expect(flagsOf(result, 3)).toEqual([]);
  });

  it('does not flag two identical fixes, nor three that span less than 10 s', () => {
    expect(run([at(0, T0, 50), at(1, T0 + 5000, 50), at(2, T0 + 20_000, 60)]).flags.flat()).toEqual([]);
    expect(run([at(0, T0, 50), at(1, T0 + 1000, 50), at(2, T0 + 2000, 50)]).flags.flat()).toEqual([]);
  });
});

describe('speed gate (REQ-CLN-4)', () => {
  it('excludes a single far-off fix and keeps the track around it', () => {
    const fixes = ride(10, 10);
    fixes[5] = at(5, T0 + 5000, 1000); // 1 km away, one second later
    const result = run(fixes);
    expect(flagsOf(result, 5)).toEqual(['SPEED_GATE']);
    expect(result.accepted.filter(Boolean)).toHaveLength(9);
    expect(result.accepted[6]).toBe(true);
  });

  it('accepts a real 120 km/h drive in a car', () => {
    const result = run(ride(60, 120 / 3.6));
    expect(result.flags.flat()).toEqual([]);
  });

  it('judges the same 120 km/h drive against the bicycle limit', () => {
    const result = run(ride(60, 120 / 3.6), { activity: 'bicycle' });
    expect(result.flags.flat().length).toBeGreaterThan(0);
  });

  it('accepts a 4-minute walk at walking pace', () => {
    const result = run(ride(240, 1.4), { activity: 'walking' });
    expect(result.flags.flat()).toEqual([]);
  });

  it('recovers when the first fix is wrong, within about a minute', () => {
    // The real track wobbles by 1 m, as a receiver does, so it is not stale.
    const fixes = [
      at(0, T0, 1000),
      ...Array.from({ length: 30 }, (_, i) => at(i + 1, T0 + (i + 1) * 1000, i % 2)),
    ];
    const result = run(fixes);
    const lastTen = result.accepted.slice(-10);
    expect(lastTen.every(Boolean)).toBe(true);
  });

  it('lets through at most one fix of a far-off cluster, once the time allows it at car speed', () => {
    // Known weakness: at 300 km/h a fix 2 km away becomes reachable after 24 s,
    // so one such fix can pass. The reference median keeps the rest out.
    const home = Array.from({ length: 30 }, (_, i) => at(i, T0 + i * 1000, i % 2));
    const cluster = Array.from({ length: 30 }, (_, i) => at(30 + i, T0 + (30 + i) * 1000, 2000 + (i % 2)));
    const back = Array.from({ length: 20 }, (_, i) => at(60 + i, T0 + (60 + i) * 1000, i % 2));
    const result = run([...home, ...cluster, ...back]);
    const acceptedFar = result.accepted.slice(30, 60).filter(Boolean).length;
    expect(acceptedFar).toBeLessThanOrEqual(1);
    expect(result.accepted.slice(60).every(Boolean)).toBe(true);
  });
});

/** Fixes one second apart at a fixed place, with ±5 m wander. */
function stationary(count: number, startT = T0): Fix[] {
  return Array.from({ length: count }, (_, i) => {
    const wobble = (i % 3) - 1; // -1, 0, 1 for ±5 m
    return at(i, startT + i * 1000, wobble * 5, (i % 2) * 5);
  });
}

describe('stops (REQ-CLN-6, REQ-CLN-7)', () => {
  it('marks a ten-minute stop with jitter as one stop, with every fix STOP', () => {
    const result = run(stationary(600));
    expect(result.stops).toEqual([{ fromT: T0, toT: T0 + 599_000, confirmed: null }]);
    expect(result.flags.every((f) => f.includes('STOP'))).toBe(true);
  });

  it('does not call a slow drift of 2 m/s a stop, however long it lasts', () => {
    const drift = Array.from({ length: 80 }, (_, i) => at(i, T0 + i * 1000, i * 2));
    const result = run(drift);
    expect(result.stops).toEqual([]);
  });

  it('does not call a 40 s wander a stop, because it is shorter than a minute', () => {
    const result = run(stationary(40));
    expect(result.stops).toEqual([]);
  });

  it('records a stop whose sensor shows it still as confirmed', () => {
    const result = run(stationary(120), { motionStill: () => true });
    expect(result.stops[0]?.confirmed).toBe(true);
  });

  it('drops a stop that the sensor shows moving, and flags its fixes STOP_CHECK', () => {
    const result = run(stationary(120), { motionStill: () => false });
    expect(result.stops).toEqual([]);
    expect(result.flags.every((f) => f.includes('STOP_CHECK') && !f.includes('STOP'))).toBe(true);
  });
});

describe('gaps between records (REQ-CLN-8, REQ-CLN-12)', () => {
  it('counts a gap between two fixes at the same place as a stop, not as signal loss', () => {
    const before = stationary(70);
    const after = [at(70, T0 + 70_000 + 120_000), at(71, T0 + 70_000 + 121_000)];
    const result = run([...before, ...after]);
    expect(result.gaps).toEqual([
      { fromT: T0 + 69_000, toT: T0 + 190_000, kind: 'stop', confirmed: null },
    ]);
  });

  it('calls a gap to a different place signal loss', () => {
    const result = run([at(0, T0), at(1, T0 + 120_000, 500)], { motionStill: () => null });
    expect(result.gaps[0]?.kind).toBe('loss');
  });

  it('calls a gap during a pause a pause, not signal loss', () => {
    const result = run([at(0, T0), at(1, T0 + 120_000, 0)], {
      pauses: [{ from: T0 + 10_000, to: T0 + 110_000 }],
    });
    expect(result.gaps[0]?.kind).toBe('pause');
  });

  it('does not report a gap of 60 s or less', () => {
    const result = run([at(0, T0), at(1, T0 + 60_000, 500)]);
    expect(result.gaps).toEqual([]);
  });
});
