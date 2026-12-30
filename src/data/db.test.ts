import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { T0 } from '../core/testFixtures';
import { DB_VERSION, openDatabase } from './db';
import { LogRepository } from './logRepository';

describe('upgrading an existing database (REQ-STO-3)', () => {
  it('moves a version 1 database to the current version, keeping its logs', async () => {
    const name = 'upgrade-from-v1';

    // Build a database exactly as version 1 of the app did.
    const old = await openDB(name, 1, {
      upgrade(db) {
        const logs = db.createObjectStore('logs', { keyPath: 'id' });
        logs.createIndex('by-status', 'status');
        logs.createIndex('by-startedAt', 'startedAt');
        const points = db.createObjectStore('points', { keyPath: ['logId', 'seq'] });
        points.createIndex('by-log', 'logId');
      },
    });
    await old.put('logs', {
      id: 'old-log',
      name: '20261119-0900',
      startedAt: T0,
      endedAt: T0 + 60_000,
      status: 'finished',
      pauses: [],
      stats: null,
      pointCount: 0,
    });
    old.close();

    const db = await openDatabase(name);
    expect(db.version).toBe(DB_VERSION);
    expect(db.objectStoreNames.contains('motion')).toBe(true);
    expect((await db.get('logs', 'old-log'))?.name).toBe('20261119-0900');
    db.close();
  });

  it('makes accelerometer samples storable after the upgrade', async () => {
    const repo = await LogRepository.open('upgrade-then-write');
    const log = await repo.createLog({ startedAt: T0 });
    await repo.appendMotion([{ logId: log.id, seq: 0, t: T0, x: 1, y: 2, z: 3 }]);
    expect(await repo.readMotion(log.id)).toEqual([
      { logId: log.id, seq: 0, t: T0, x: 1, y: 2, z: 3 },
    ]);
  });
});

describe('upgrading a version 2 database (REQ-STO-7, §12)', () => {
  it('keeps existing fixes, which read back with empty satellite, provider and flag fields', async () => {
    const name = 'upgrade-from-v2';
    const old = await openDB(name, 2, {
      upgrade(db) {
        const logs = db.createObjectStore('logs', { keyPath: 'id' });
        logs.createIndex('by-status', 'status');
        logs.createIndex('by-startedAt', 'startedAt');
        const points = db.createObjectStore('points', { keyPath: ['logId', 'seq'] });
        points.createIndex('by-log', 'logId');
        db.createObjectStore('motion', { keyPath: ['logId', 'seq'] });
      },
    });
    await old.put('logs', {
      id: 'v2-log',
      name: '20261119-0900',
      startedAt: T0,
      endedAt: T0 + 60_000,
      status: 'finished',
      pauses: [],
      stats: null,
      pointCount: 1,
    });
    // A fix as version 2 wrote it: no satellites, provider or flags.
    await old.put('points', { logId: 'v2-log', seq: 0, t: T0, lat: 48, lon: 17, alt: null, acc: 5, spd: null, hdg: null });
    old.close();

    const repo = await LogRepository.open(name);
    const points = await repo.readPoints('v2-log');
    expect(points).toEqual([
      { logId: 'v2-log', seq: 0, t: T0, lat: 48, lon: 17, alt: null, acc: 5, spd: null, hdg: null, satellites: null, provider: null, flags: [] },
    ]);
    const streamed = [];
    for await (const fix of repo.streamPoints('v2-log')) streamed.push(fix);
    expect(streamed).toEqual(points);
    expect((await repo.getLog('v2-log'))?.name).toBe('20261119-0900');
  });
});

describe('deleting a log (REQ-REC-13, REQ-MOT-8)', () => {
  it('removes its accelerometer samples along with its fixes and metadata', async () => {
    const repo = await LogRepository.open('delete-cascades');
    const keep = await repo.createLog({ startedAt: T0 });
    const drop = await repo.createLog({ startedAt: T0 + 1 });
    await repo.appendMotion([
      { logId: keep.id, seq: 0, t: T0, x: 0, y: 0, z: 9.8 },
      { logId: drop.id, seq: 0, t: T0, x: 0, y: 0, z: 9.8 },
      { logId: drop.id, seq: 1, t: T0 + 16, x: 0, y: 0, z: 9.8 },
    ]);

    await repo.deleteLog(drop.id);

    expect(await repo.countMotion(drop.id)).toBe(0);
    expect(await repo.countMotion(keep.id)).toBe(1);
  });
});
