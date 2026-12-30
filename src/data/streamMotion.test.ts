import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { T0 } from '../core/testFixtures';
import type { MotionSample } from '../core/types';
import { LogRepository } from './logRepository';

let repo: LogRepository;
let dbCounter = 0;

beforeEach(async () => {
  repo = await LogRepository.open(`stream-motion-db-${dbCounter++}`);
});

async function collect(logId: string): Promise<MotionSample[]> {
  const out: MotionSample[] = [];
  for await (const sample of repo.streamMotion(logId)) out.push(sample);
  return out;
}

describe('streaming accelerometer readings (REQ-EXP-11)', () => {
  it('yields readings in seq order, even when stored out of order', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    await repo.appendMotion([
      { logId: log.id, seq: 2, t: T0 + 32, x: 2, y: 0, z: 9.8 },
      { logId: log.id, seq: 0, t: T0, x: 0, y: 0, z: 9.8 },
      { logId: log.id, seq: 1, t: T0 + 16, x: 1, y: 0, z: 9.8 },
    ]);

    expect((await collect(log.id)).map((s) => s.seq)).toEqual([0, 1, 2]);
  });

  it('yields only the readings of the requested log', async () => {
    const a = await repo.createLog({ startedAt: T0 });
    const b = await repo.createLog({ startedAt: T0 + 1 });
    await repo.appendMotion([
      { logId: a.id, seq: 0, t: T0, x: 1, y: 1, z: 1 },
      { logId: b.id, seq: 0, t: T0, x: 2, y: 2, z: 2 },
      { logId: a.id, seq: 1, t: T0 + 16, x: 1, y: 1, z: 1 },
    ]);

    const streamed = await collect(a.id);
    expect(streamed).toHaveLength(2);
    expect(streamed.every((s) => s.logId === a.id)).toBe(true);
  });

  it('pages through a log longer than one page, in order and without gaps', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    const count = 2_500; // more than two pages of 1,000
    await repo.appendMotion(
      Array.from({ length: count }, (_, i) => ({
        logId: log.id,
        seq: i,
        t: T0 + i * 16,
        x: i,
        y: 0,
        z: 9.8,
      })),
    );

    const streamed = await collect(log.id);
    expect(streamed).toHaveLength(count);
    expect(streamed.map((s) => s.seq)).toEqual(Array.from({ length: count }, (_, i) => i));
  });

  it('yields nothing for a log with no readings', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    expect(await collect(log.id)).toEqual([]);
  });

  it('keeps null axes as null', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    await repo.appendMotion([{ logId: log.id, seq: 0, t: T0, x: null, y: 0.5, z: null }]);

    expect(await collect(log.id)).toEqual([
      { logId: log.id, seq: 0, t: T0, x: null, y: 0.5, z: null },
    ]);
  });
});
