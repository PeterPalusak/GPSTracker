import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CSV_COLUMNS, CSV_EXTENSION, CSV_MIME } from '../core/export';
import { fixAt, straightRun, T0 } from '../core/testFixtures';
import type { Fix, MotionSample } from '../core/types';
import { LogRepository } from '../data/logRepository';
import { prepareCsvExport } from './useCsvExport';

let repo: LogRepository;
let dbCounter = 0;

beforeEach(async () => {
  repo = await LogRepository.open(`csv-export-db-${dbCounter++}`);
});

/** Rows of a CSV file as records keyed by column name. */
function parseFile(text: string): Record<string, string>[] {
  const [header, ...lines] = text.slice(0, -2).split('\r\n');
  const names = header!.split(',');
  expect(names).toEqual([...CSV_COLUMNS]);
  return lines.map((line) => {
    const cells = line.split(',');
    return Object.fromEntries(names.map((name, i) => [name, cells[i]!]));
  });
}

describe('preparing a log for export (REQ-EXP-11, REQ-EXP-17, REQ-EXP-18)', () => {
  it('names the file after the log and gives it the CSV type', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    const file = await prepareCsvExport(repo, log);

    expect(file.name).toBe(`${log.name}_tracker.${CSV_EXTENSION}`);
    expect(file.mimeType).toBe(CSV_MIME);
  });

  it('writes every stored fix and reading, and no others', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    const other = await repo.createLog({ startedAt: T0 + 1 });

    const fixes: Fix[] = straightRun(5, 10, { alt: 200, spd: 10, acc: 5 }).map((f) => ({
      ...f,
      logId: log.id,
    }));
    await repo.appendFixes(log.id, fixes);
    await repo.appendFixes(other.id, [{ ...fixes[0]!, logId: other.id }]);

    const readings: MotionSample[] = Array.from({ length: 60 }, (_, i) => ({
      logId: log.id,
      seq: i,
      t: T0 + i * 16,
      x: 0.1,
      y: -0.2,
      z: 9.8,
    }));
    await repo.appendMotion(readings);

    const rows = parseFile((await prepareCsvExport(repo, log)).text);
    expect(rows.filter((r) => r.type === 'fix')).toHaveLength(5);
    expect(rows.filter((r) => r.type === 'motion')).toHaveLength(60);
  });

  it('keeps the stored values intact in the file', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    await repo.appendFixes(log.id, [{ ...fixAt(0, 0, 0, { alt: 212.44, spd: 12.4 }), logId: log.id }]);
    await repo.appendMotion([{ logId: log.id, seq: 0, t: T0 + 16, x: 0.124, y: -0.051, z: 9.812 }]);

    const rows = parseFile((await prepareCsvExport(repo, log)).text);
    const fix = rows.find((r) => r.type === 'fix')!;
    const reading = rows.find((r) => r.type === 'motion')!;

    expect(fix).toMatchObject({ t_ms: String(T0), alt_m: '212.4', spd_mps: '12.40' });
    expect(reading).toMatchObject({ t_ms: String(T0 + 16), x_mps2: '0.124', y_mps2: '-0.051' });
  });

  it('writes the header alone for a log with no records', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    const file = await prepareCsvExport(repo, log);
    expect(parseFile(file.text)).toEqual([]);
  });

  it('writes fix rows only for a log recorded without the accelerometer (REQ-EXP-19)', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    await repo.appendFixes(log.id, straightRun(3, 10).map((f) => ({ ...f, logId: log.id })));

    const rows = parseFile((await prepareCsvExport(repo, log)).text);
    expect(rows.map((r) => r.type)).toEqual(['fix', 'fix', 'fix']);
  });

  it('leaves the stored log unchanged (REQ-EXP-18)', async () => {
    const log = await repo.createLog({ startedAt: T0 });
    await repo.appendFixes(log.id, [{ ...fixAt(0, 0, 0), logId: log.id }]);
    await repo.appendMotion([{ logId: log.id, seq: 0, t: T0, x: 1, y: 1, z: 1 }]);
    const before = await repo.getLog(log.id);

    await prepareCsvExport(repo, log);

    expect(await repo.getLog(log.id)).toEqual(before);
    expect(await repo.countPoints(log.id)).toBe(1);
    expect(await repo.countMotion(log.id)).toBe(1);
  });
});
