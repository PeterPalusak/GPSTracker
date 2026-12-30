import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { METRES_PER_DEG_LAT, T0 } from '../core/testFixtures';
import { LogRepository } from '../data/logRepository';
import { FakeLocationSource } from '../platform/FakeLocationSource';
import type { RawFix } from '../platform/LocationSource';
import { Recorder } from './recorder';

let repo: LogRepository;
let source: FakeLocationSource;
let clock = T0;
let dbCounter = 0;

beforeEach(async () => {
  clock = T0;
  repo = await LogRepository.open(`cleaning-db-${dbCounter++}`);
  source = new FakeLocationSource();
});

const advance = (ms: number): number => (clock += ms);

function fix(northMetres: number, overrides: Partial<RawFix> = {}): RawFix {
  return {
    t: clock,
    lat: 48 + northMetres / METRES_PER_DEG_LAT,
    lon: 17,
    alt: null,
    acc: 8,
    spd: null,
    hdg: null,
    ...overrides,
  };
}

/** A recorder whose route activity comes from `activity`. */
function recorderWith(activity: 'car' | 'bicycle' = 'car'): Recorder {
  return new Recorder({
    repository: repo,
    source,
    now: () => clock,
    loadRouteActivity: async () => activity,
  });
}

/** Ten fixes a second apart at 10 m/s, with one far-off fix in the middle. */
async function rideWithFarFix(recorder: Recorder): Promise<void> {
  for (let i = 0; i < 10; i++) {
    source.emitOne(fix(i * 10, { spd: 10 }));
    advance(1000);
  }
  source.emitOne(fix(5000, { spd: null })); // 5 km away, one second later
  advance(1000);
  for (let i = 10; i < 20; i++) {
    source.emitOne(fix(i * 10, { spd: 10 }));
    advance(1000);
  }
  await recorder.settled();
}

describe('cleaning on Stop (§12, REQ-STO-2)', () => {
  it('writes the flags back to the stored fix, and leaves its position unchanged', async () => {
    const recorder = recorderWith();
    const log = await recorder.start();
    await rideWithFarFix(recorder);
    const sentLat = 48 + 5000 / METRES_PER_DEG_LAT;
    await recorder.stop();

    const stored = await repo.readPoints(log.id);
    const far = stored.find((f) => (f.flags ?? []).includes('SPEED_GATE'));
    expect(far).toBeDefined();
    expect(far?.lat).toBe(sentLat);
    expect(far?.lon).toBe(17);
    expect(stored.filter((f) => (f.flags ?? []).length === 0).length).toBe(stored.length - 1);
  });

  it('computes the statistics from accepted fixes only', async () => {
    const recorder = recorderWith();
    const log = await recorder.start();
    await rideWithFarFix(recorder);
    await recorder.stop();

    const done = await repo.getLog(log.id);
    expect(done?.stats?.quality.excluded.SPEED_GATE).toBe(1);
    expect(done?.stats?.maxSpeed).toBeLessThan(20);
    expect(done?.stats?.distance).toBeLessThan(400);
  });

  it('stamps the statistics with the rules and the chosen activity', async () => {
    const recorder = recorderWith('bicycle');
    const log = await recorder.start();
    await rideWithFarFix(recorder);
    await recorder.stop();

    const done = await repo.getLog(log.id);
    expect(done?.stats?.cleaning).toEqual({ version: 1, activity: 'bicycle' });
  });
});

describe('live panel (plan §3.2, REQ-STAT-22)', () => {
  it('leaves the far-off fix out of the live figures while recording', async () => {
    const recorder = recorderWith();
    await recorder.start();
    await rideWithFarFix(recorder);
    const live = recorder.snapshot().stats;
    expect(live.maxSpeed).toBeLessThan(20);
    expect(recorder.snapshot().pointCount).toBe(21);
  });
});

describe('recovery of an interrupted log (REQ-REC-16)', () => {
  it('computes the statistics and flags when the app restarts', async () => {
    const first = recorderWith();
    const log = await first.start();
    await rideWithFarFix(first);
    // No Stop: the app was killed. A new recorder recovers the log.

    const second = recorderWith();
    const recovered = await second.recoverInterrupted();
    expect(recovered?.id).toBe(log.id);
    expect(recovered?.status).toBe('unfinished');
    expect(recovered?.stats?.quality.fixesTotal).toBe(21);
    expect(recovered?.stats?.quality.excluded.SPEED_GATE).toBe(1);
    const stored = await repo.readPoints(log.id);
    expect(stored.some((f) => (f.flags ?? []).includes('SPEED_GATE'))).toBe(true);
  });
});
