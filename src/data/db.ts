/**
 * IndexedDB schema and connection (REQ-STO-1, REQ-STO-3).
 *
 * Two object stores, deliberately separate: appending a fix must not
 * require rewriting the whole log. `points` uses a compound key of
 * [logId, seq], which makes an append O(1), reading a log one cursor over
 * a range, and deleting a log one range delete.
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Fix, LogMeta, LogStatus, MotionSample } from '../core/types';

export const DB_NAME = 'gps-logger';
/** 1: logs and points. 2: motion (accelerometer) samples. 3: fix satellites, provider and flags. */
export const DB_VERSION = 3;

export interface GpsLoggerDB extends DBSchema {
  logs: {
    key: string;
    value: LogMeta;
    indexes: {
      'by-status': LogStatus;
      'by-startedAt': number;
    };
  };
  points: {
    key: [string, number];
    value: Fix;
    indexes: {
      'by-log': string;
    };
  };
  motion: {
    key: [string, number];
    value: MotionSample;
  };
}

export type Database = IDBPDatabase<GpsLoggerDB>;

export function openDatabase(name: string = DB_NAME): Promise<Database> {
  return openDB<GpsLoggerDB>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      // Each step runs only for databases older than it, so an existing
      // install upgrades in place and keeps every stored log (REQ-STO-7).
      if (oldVersion < 1) {
        const logs = db.createObjectStore('logs', { keyPath: 'id' });
        // Finding the log left open by a kill (REQ-REC-15) must not scan.
        logs.createIndex('by-status', 'status');
        // Newest-first listing (REQ-NAV-2).
        logs.createIndex('by-startedAt', 'startedAt');

        const points = db.createObjectStore('points', { keyPath: ['logId', 'seq'] });
        points.createIndex('by-log', 'logId');
      }

      if (oldVersion < 2) {
        // Same key shape as points, so pointRange() bounds one log here too.
        db.createObjectStore('motion', { keyPath: ['logId', 'seq'] });
      }

      // Version 3 needs no store change. The new fix fields are optional, and
      // older records are given their defaults when they are read
      // (withFixDefaults), so existing logs are kept as they are (REQ-STO-7).
    },
  });
}

/**
 * Key range covering every point of one log.
 *
 * `seq` starts at 0 and increments, so bounding by MAX_SAFE_INTEGER covers
 * any log that could realistically exist — a 1 Hz recording would need
 * ~285 million years to reach it.
 */
export function pointRange(logId: string): IDBKeyRange {
  return pointRangeFrom(logId, 0);
}

/** Key range for one log's records from `fromSeq` onwards, in `seq` order. */
export function pointRangeFrom(logId: string, fromSeq: number): IDBKeyRange {
  return IDBKeyRange.bound([logId, fromSeq], [logId, Number.MAX_SAFE_INTEGER]);
}
