import { describe, expect, it } from 'vitest';
import { straightRun, T0 } from '../testFixtures';
import { computeTrackStats } from '../trackStats';
import type { Fix } from '../types';
import { analysePerformance } from './analysis';

/** A steady 10 m/s run with one fix that jumps 1 km and reports 60 m/s. */
function spikedRun(): Fix[] {
  return straightRun(60, 10).map((f, i) => (i === 30 ? { ...f, lat: f.lat + 0.01, spd: 60 } : f));
}

function withCleaningFlags(fixes: Fix[]): Fix[] {
  const last = fixes[fixes.length - 1]!.t;
  const { flags } = computeTrackStats(fixes, { startedAt: T0, endedAt: last, pauses: [], activity: 'motorbike' });
  return fixes.map((f, i) => ({ ...f, flags: flags[i]! }));
}

describe('the performance analysis reads the cleaned track (REQ-ACC-122)', () => {
  it('does not let a spike the cleaning excluded change the results', () => {
    const spiked = spikedRun();
    const cleaned = analysePerformance(withCleaningFlags(spiked), 'motorcycle');
    const withoutSpike = analysePerformance(spiked.filter((_, i) => i !== 30), 'motorcycle');
    expect(cleaned.summary.excludedCleaning).toBe(1);
    expect(cleaned.phases).toEqual(withoutSpike.phases);
    expect(cleaned.brakings).toEqual(withoutSpike.brakings);
  });

  it('shows the same spike as a phantom phase when nothing excluded it', () => {
    // Why the cleaning matters: without it the spike reads as a 60 m/s phase.
    const raw = analysePerformance(spikedRun(), 'motorcycle');
    expect(raw.phases.some((p) => p.peakSpeed >= 60)).toBe(true);
  });
});
