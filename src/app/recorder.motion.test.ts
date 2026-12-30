import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { METRES_PER_DEG_LAT, T0 } from '../core/testFixtures';
import { LogRepository } from '../data/logRepository';
import { FakeLocationSource } from '../platform/FakeLocationSource';
import { FakeMotionSource } from '../platform/FakeMotionSource';
import type { RawFix } from '../platform/LocationSource';
import type { RawMotionSample } from '../platform/MotionSource';
import { Recorder } from './recorder';

let repo: LogRepository;
let source: FakeLocationSource;
let motion: FakeMotionSource;
let recorder: Recorder;
let clock = T0;
let dbCounter = 0;

beforeEach(async () => {
  clock = T0;
  repo = await LogRepository.open(`motion-db-${dbCounter++}`);
  source = new FakeLocationSource();
  motion = new FakeMotionSource();
  recorder = new Recorder({ repository: repo, source, motion, now: () => clock });
});

const advance = (ms: number): number => (clock += ms);

function fix(northMetres: number): RawFix {
  return {
    t: clock,
    lat: 48 + northMetres / METRES_PER_DEG_LAT,
    lon: 17,
    alt: null,
    acc: 8,
    spd: 10,
    hdg: null,
  };
}

function reading(offsetMs: number, x = 0.5): RawMotionSample {
  return { t: clock + offsetMs, x, y: -0.2, z: 9.8 };
}

describe('logging accelerometer alongside GPS (REQ-MOT-1, REQ-MOT-3)', () => {
  it('starts the accelerometer with the log', async () => {
    await recorder.start();
    expect(motion.running).toBe(true);
  });

  it('writes readings with the GPS batch that follows them, in order', async () => {
    const log = await recorder.start();
    motion.emit([reading(0, 0.1), reading(16, 0.2)]);
    source.emitOne(fix(0));
    await recorder.settled();

    const stored = await repo.readMotion(log.id);
    expect(stored.map((s) => s.x)).toEqual([0.1, 0.2]);
    expect(stored.map((s) => s.seq)).toEqual([0, 1]);
    expect(stored.every((s) => s.logId === log.id)).toBe(true);
    expect(stored[0]!.t).toBe(T0);
    expect(stored[1]!.t).toBe(T0 + 16);
  });

  it('keeps GPS fixes and readings in step: both are stored for the same log', async () => {
    const log = await recorder.start();
    for (let i = 0; i < 3; i++) {
      motion.emit(Array.from({ length: 60 }, (_, k) => reading(k * 16)));
      source.emitOne(fix(i * 10));
      advance(1000);
    }
    await recorder.settled();

    expect(await repo.countPoints(log.id)).toBe(3);
    expect(await repo.countMotion(log.id)).toBe(180);
  });

  it('writes readings even when no GPS fix has been accepted yet', async () => {
    const log = await recorder.start();
    motion.emit([reading(0), reading(16)]);
    // A poor fix is held back by the acquisition gate, but the sensor still counts.
    source.emitOne(fix(0));
    source.emitOne({ ...fix(0), acc: 2_000 });
    await recorder.settled();

    expect(await repo.countPoints(log.id)).toBe(0);
    expect(await repo.countMotion(log.id)).toBe(2);
  });

  it('flushes once enough readings queue, without waiting for a GPS fix', async () => {
    const log = await recorder.start();
    motion.emit(Array.from({ length: 500 }, (_, k) => reading(k)));
    await recorder.settled();

    expect(await repo.countMotion(log.id)).toBe(500);
  });

  it('keeps readings, unchanged, when the sensor reports a missing axis (REQ-MOT-2)', async () => {
    const log = await recorder.start();
    motion.emitOne({ t: T0, x: null, y: null, z: 9.81 });
    source.emitOne(fix(0));
    await recorder.settled();

    const [stored] = await repo.readMotion(log.id);
    expect(stored).toMatchObject({ x: null, y: null, z: 9.81 });
  });

  it('writes buffered readings when the log is stopped', async () => {
    const log = await recorder.start();
    motion.emit([reading(0), reading(16), reading(32)]);
    await recorder.stop();

    expect(await repo.countMotion(log.id)).toBe(3);
    expect(motion.running).toBe(false);
  });

  it('stops the accelerometer on pause and writes what it had', async () => {
    const log = await recorder.start();
    motion.emit([reading(0)]);
    await recorder.pause();

    expect(motion.running).toBe(false);
    expect(await repo.countMotion(log.id)).toBe(1);
  });

  it('restarts the accelerometer on resume, into the same log', async () => {
    const log = await recorder.start();
    await recorder.pause();
    await recorder.resume();
    expect(motion.running).toBe(true);

    motion.emit([reading(0)]);
    await recorder.stop();
    expect(await repo.countMotion(log.id)).toBe(1);
  });

  it('drops readings that arrive while paused', async () => {
    const log = await recorder.start();
    await recorder.pause();
    motion.emit([reading(0), reading(16)]); // a late delivery after pause
    await recorder.resume();
    await recorder.stop();

    expect(await repo.countMotion(log.id)).toBe(0);
  });

  it('numbers readings from zero in each log', async () => {
    const first = await recorder.start();
    motion.emit([reading(0), reading(16)]);
    await recorder.stop();

    const second = await recorder.start();
    motion.emit([reading(0)]);
    await recorder.stop();

    expect((await repo.readMotion(first.id)).map((s) => s.seq)).toEqual([0, 1]);
    expect((await repo.readMotion(second.id)).map((s) => s.seq)).toEqual([0]);
  });

  it('discards buffered readings and stored samples on cancel', async () => {
    const log = await recorder.start();
    motion.emit([reading(0)]);
    source.emitOne(fix(0));
    await recorder.settled();
    motion.emit([reading(16)]);

    await recorder.cancel();

    expect(motion.running).toBe(false);
    expect(await repo.countMotion(log.id)).toBe(0);
    expect(await repo.getLog(log.id)).toBeUndefined();
  });

  it('records a GPS-only log when no accelerometer is supplied', async () => {
    const gpsOnly = new Recorder({
      repository: repo,
      source: new FakeLocationSource(),
      now: () => clock,
    });
    const log = await gpsOnly.start();
    await gpsOnly.stop();
    expect(await repo.countMotion(log.id)).toBe(0);
  });
});
