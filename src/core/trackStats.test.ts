import { describe, expect, it } from 'vitest';
import { computeStats } from './statistics';
import { T0 } from './testFixtures';
import { computeTrackStats, statsAreCurrent, type TrackStatsOptions } from './trackStats';
import type { Fix, MotionSample } from './types';

const M_PER_DEG_LAT = 111_194.9;
const LON_SCALE = M_PER_DEG_LAT * Math.cos((48 * Math.PI) / 180);

function at(seq: number, t: number, north = 0, east = 0, extra: Partial<Fix> = {}): Fix {
  return {
    logId: 'L',
    seq,
    t,
    lat: 48 + north / M_PER_DEG_LAT,
    lon: 17 + east / LON_SCALE,
    alt: null,
    acc: 5,
    spd: null,
    hdg: null,
    ...extra,
  };
}

const endOf = (fixes: Fix[]) => fixes[fixes.length - 1]!.t;

function opts(fixes: Fix[], extra: Partial<TrackStatsOptions> = {}): TrackStatsOptions {
  return { startedAt: T0, endedAt: endOf(fixes), pauses: [], activity: 'car', ...extra };
}

/** A steady drive north at `mps`, one fix a second, with the device's speed. */
function drive(count: number, mps: number, startSeq = 0): Fix[] {
  return Array.from({ length: count }, (_, i) =>
    at(startSeq + i, T0 + i * 1000, i * mps, 0, { spd: mps, alt: 100 + i * 0.5 }),
  );
}

describe('a clean track gives the same figures as before (§12 acceptance)', () => {
  it('matches the raw statistics when no fix is flagged', () => {
    const fixes = drive(120, 12);
    const { stats, flags } = computeTrackStats(fixes, opts(fixes));
    const raw = computeStats(fixes, { startedAt: T0, endedAt: endOf(fixes), pauses: [] });
    expect(flags.flat()).toEqual([]);
    expect(stats.distance).toBeCloseTo(raw.distance, 6);
    expect(stats.overallTime).toBe(raw.overallTime);
    expect(stats.movingTime).toBe(raw.movingTime);
    expect(stats.maxSpeed).toBe(raw.maxSpeed);
    expect(stats.gain).toBeCloseTo(raw.gain, 6);
    expect(stats.drop).toBeCloseTo(raw.drop, 6);
  });
});

describe('exclusions (REQ-STAT-20, REQ-STAT-18)', () => {
  it('does not let a single far-off fix set the maximum speed', () => {
    const fixes = drive(20, 10);
    // No device speed, so the far fix would imply a 2 km jump in one second.
    fixes[10] = at(10, T0 + 10_000, 2000);
    const { stats } = computeTrackStats(fixes, opts(fixes));
    expect(stats.maxSpeed).toBeLessThan(15);
    expect(stats.quality.excluded.SPEED_GATE).toBe(1);
  });

  it('keeps the distance of a far-off fix out of the total', () => {
    const fixes = drive(20, 10);
    fixes[10] = at(10, T0 + 10_000, 2000);
    const { stats } = computeTrackStats(fixes, opts(fixes));
    expect(stats.distance).toBeLessThan(250);
  });

  it('counts the excluded fixes by flag, and the accepted fixes', () => {
    const fixes = [at(0, T0, 0, 0, { acc: 80 }), ...drive(10, 10, 1)];
    const { stats } = computeTrackStats(fixes, opts(fixes));
    expect(stats.quality.excluded.ACC_HIGH).toBe(1);
    expect(stats.quality.fixesAccepted).toBe(10);
    expect(stats.quality.fixesTotal).toBe(11);
  });

  it('reports the median accuracy of the accepted fixes only', () => {
    const fixes = [at(0, T0, 0, 0, { acc: 50 }), ...drive(5, 10, 1).map((f) => ({ ...f, acc: 4 }))];
    expect(computeTrackStats(fixes, opts(fixes)).stats.quality.medianAccuracy).toBe(4);
  });

  it('keeps altitude spikes of excluded fixes out of the gain and drop', () => {
    const fixes = drive(20, 10);
    fixes[10] = { ...at(10, T0 + 10_000, 2000), alt: 9000 };
    const { stats } = computeTrackStats(fixes, opts(fixes));
    expect(stats.maxAlt).toBeLessThan(200);
    expect(stats.gain).toBeLessThan(20);
  });
});

describe('stops (REQ-CLN-6, REQ-CLN-7, REQ-STAT-16)', () => {
  /** Ten minutes at one place with ±5 m wander and no device speed. */
  function stationary(count: number): Fix[] {
    return Array.from({ length: count }, (_, i) => at(i, T0 + i * 1000, (i % 3) * 5 - 5, (i % 2) * 5));
  }

  it('adds no distance and no moving time for jitter in a stop, and reports the stopped time', () => {
    const fixes = stationary(600);
    const { stats } = computeTrackStats(fixes, opts(fixes));
    const raw = computeStats(fixes, { startedAt: T0, endedAt: endOf(fixes), pauses: [] });
    expect(raw.distance).toBeGreaterThan(500); // the jitter the raw figure would count
    expect(stats.distance).toBe(0);
    expect(stats.movingTime).toBe(0);
    expect(stats.stoppedTime).toBe(599_000);
    expect(stats.overallTime).toBe(599_000);
  });

  it('counts the movement when the sensor shows the phone moving during the stop', () => {
    const fixes = stationary(120);
    const shaking: MotionSample[] = Array.from({ length: 1200 }, (_, i) => ({
      logId: 'L',
      seq: i,
      t: T0 + i * 100,
      x: 0,
      y: 0,
      z: 9.81 + (i % 2 === 0 ? 3 : -3),
    }));
    const { stats } = computeTrackStats(fixes, opts(fixes, { motion: shaking }));
    expect(stats.stoppedTime).toBe(0);
    expect(stats.distance).toBeGreaterThan(0);
  });

  it('reports the stop time the sensor confirmed', () => {
    const fixes = stationary(120);
    const still: MotionSample[] = Array.from({ length: 1200 }, (_, i) => ({
      logId: 'L', seq: i, t: T0 + i * 100, x: 0, y: 0, z: 9.81,
    }));
    const { stats } = computeTrackStats(fixes, opts(fixes, { motion: still }));
    expect(stats.quality.stopTimeConfirmed).toBe(stats.stoppedTime);
    expect(stats.stoppedTime).toBe(119_000);
  });

  it('counts a gap between two fixes at the same place as stopped time, not signal loss', () => {
    const before = stationary(70);
    const after = [at(70, T0 + 190_000, 0), at(71, T0 + 191_000, 0)];
    const { stats } = computeTrackStats([...before, ...after], opts([...before, ...after]));
    expect(stats.signalLoss).toEqual({ time: 0, count: 0 });
    expect(stats.stoppedTime).toBeGreaterThan(120_000);
    expect(stats.distance).toBe(0);
  });
});

describe('signal loss and pauses (REQ-STAT-21, REQ-GPS-4)', () => {
  it('reports a gap to a different place as signal loss', () => {
    const fixes = [at(0, T0, 0, 0, { spd: 10 }), at(1, T0 + 120_000, 500, 0, { spd: 10 })];
    const { stats } = computeTrackStats(fixes, opts(fixes));
    expect(stats.signalLoss).toEqual({ time: 120_000, count: 1 });
  });

  it('does not report a gap during a pause as signal loss', () => {
    const fixes = [at(0, T0, 0, 0, { spd: 10 }), at(1, T0 + 120_000, 500, 0, { spd: 10 })];
    const { stats } = computeTrackStats(fixes, {
      ...opts(fixes),
      pauses: [{ from: T0 + 10_000, to: T0 + 110_000 }],
    });
    expect(stats.signalLoss.count).toBe(0);
  });

  it('keeps the overall time excluding pauses (REQ-STAT-15)', () => {
    const fixes = drive(60, 10);
    const { stats } = computeTrackStats(fixes, {
      ...opts(fixes),
      pauses: [{ from: T0 + 10_000, to: T0 + 30_000 }],
    });
    expect(stats.overallTime).toBe(endOf(fixes) - T0 - 20_000);
  });
});

describe('stored statistics are current (REQ-CLN-14)', () => {
  it('is current only for the same rules and activity', () => {
    const fixes = drive(5, 10);
    const { stats } = computeTrackStats(fixes, opts(fixes));
    expect(statsAreCurrent(stats, 'car')).toBe(true);
    expect(statsAreCurrent(stats, 'bicycle')).toBe(false);
    expect(statsAreCurrent(null, 'car')).toBe(false);
  });
});
