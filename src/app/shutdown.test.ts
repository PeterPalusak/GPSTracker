import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { T0 } from '../core/testFixtures';
import { LogRepository } from '../data/logRepository';
import { FakeLocationSource } from '../platform/FakeLocationSource';
import { Recorder } from './recorder';
import { shutDown } from './shutdown';

describe('shutDown (REQ-NAV-40, D-B3)', () => {
  it('saves the open log before closing the app', async () => {
    const order: string[] = [];
    const result = await shutDown({
      isLogOpen: () => true,
      stop: async () => void order.push('stop'),
      exit: async () => void order.push('exit'),
    });
    expect(result).toEqual({ ok: true });
    expect(order).toEqual(['stop', 'exit']);
  });

  it('closes the app without stopping anything when no log is open', async () => {
    const stop = vi.fn(async () => {});
    const exit = vi.fn(async () => {});
    const result = await shutDown({ isLogOpen: () => false, stop, exit });
    expect(result).toEqual({ ok: true });
    expect(stop).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledOnce();
  });

  it('stays open and reports the error when the log cannot be saved', async () => {
    const exit = vi.fn(async () => {});
    const result = await shutDown({
      isLogOpen: () => true,
      stop: async () => {
        throw new Error('disk full');
      },
      exit,
    });
    expect(exit).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain('disk full');
  });

  it('reports a failure to close, after the log was saved', async () => {
    const stop = vi.fn(async () => {});
    const result = await shutDown({
      isLogOpen: () => true,
      stop,
      exit: async () => {
        throw new Error('no activity');
      },
    });
    expect(stop).toHaveBeenCalledOnce();
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain('could not be closed');
  });
});

describe('shutDown with the recorder', () => {
  let repo: LogRepository;
  let source: FakeLocationSource;
  let recorder: Recorder;
  let dbCounter = 0;

  beforeEach(async () => {
    repo = await LogRepository.open(`shutdown-db-${dbCounter++}`);
    source = new FakeLocationSource();
    recorder = new Recorder({ repository: repo, source, now: () => T0 });
  });

  const deps = (exit: () => Promise<void>) => ({
    isLogOpen: () => recorder.snapshot().recording !== 'idle',
    stop: () => recorder.stop(),
    exit,
  });

  it('saves a recording log as finished, not discarded (REQ-REC-5)', async () => {
    const log = await recorder.start();
    const exit = vi.fn(async () => {});

    await shutDown(deps(exit));

    expect(exit).toHaveBeenCalledOnce();
    expect(recorder.snapshot().recording).toBe('idle');
    const stored = await repo.getLog(log.id);
    expect(stored?.status).toBe('finished');
  });

  it('saves a paused log as finished (REQ-REC-6a)', async () => {
    const log = await recorder.start();
    await recorder.pause();

    await shutDown(deps(async () => {}));

    expect((await repo.getLog(log.id))?.status).toBe('finished');
  });

  it('saves a performance log as finished', async () => {
    const log = await recorder.start({ type: 'performance' });

    await shutDown(deps(async () => {}));

    expect((await repo.getLog(log.id))?.status).toBe('finished');
  });
});
