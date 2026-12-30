import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { METRES_PER_DEG_LAT, T0 } from '../core/testFixtures';
import { computeTrackStats } from '../core/trackStats';
import type { Fix } from '../core/types';
import { LogRepository } from '../data/logRepository';
import { refreshStaleStats } from './trackStatsCache';

/** A finished log with one far-off fix, its statistics stamped for `stampedAs`. */
async function storedLog(repo: LogRepository, stampedAs: 'car' | 'bicycle'): Promise<string> {
  const log = await repo.createLog({ startedAt: T0, type: 'route' });
  const fixes: Fix[] = Array.from({ length: 12 }, (_, i) => ({
    logId: log.id,
    seq: i,
    t: T0 + i * 1000,
    lat: 48 + (i === 6 ? 5000 : i * 10) / METRES_PER_DEG_LAT,
    lon: 17,
    alt: null,
    acc: 5,
    spd: null,
    hdg: null,
  }));
  await repo.appendFixes(log.id, fixes);
  const endedAt = T0 + 11_000;
  const { stats } = computeTrackStats(fixes, { startedAt: T0, endedAt, pauses: [], activity: stampedAs });
  await repo.finaliseLog(log.id, { endedAt, status: 'finished', stats });
  return log.id;
}

describe('stored statistics follow the rules and the activity (REQ-CLN-14)', () => {
  it('recalculates statistics stamped with another activity, once', async () => {
    const repo = await LogRepository.open('cache-stale-activity');
    const id = await storedLog(repo, 'bicycle');

    expect(await refreshStaleStats(repo, async () => 'car')).toBe(1);
    expect((await repo.getLog(id))?.stats?.cleaning.activity).toBe('car');

    // A second run finds nothing to do.
    expect(await refreshStaleStats(repo, async () => 'car')).toBe(0);
  });

  it('leaves current statistics alone', async () => {
    const repo = await LogRepository.open('cache-current');
    await storedLog(repo, 'car');
    expect(await refreshStaleStats(repo, async () => 'car')).toBe(0);
  });

  it('writes the flags of the recalculated statistics back to the fixes', async () => {
    const repo = await LogRepository.open('cache-flags');
    const id = await storedLog(repo, 'bicycle');
    const before = await repo.readPoints(id);
    expect(before.every((f) => (f.flags ?? []).length === 0)).toBe(true);

    await refreshStaleStats(repo, async () => 'car');
    const after = await repo.readPoints(id);
    expect(after.some((f) => (f.flags ?? []).includes('SPEED_GATE'))).toBe(true);
    expect(after.map((f) => f.lat)).toEqual(before.map((f) => f.lat));
  });
});
