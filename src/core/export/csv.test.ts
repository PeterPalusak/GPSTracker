import { describe, expect, it } from 'vitest';
import { fixAt, straightRun, T0 } from '../testFixtures';
import type { Fix, MotionSample } from '../types';
import {
  CSV_COLUMNS,
  CSV_HEADER,
  fixRow,
  formatNumber,
  fromArray,
  mergeByTime,
  motionRow,
  renderCsv,
} from './csv';

/** A reading `offsetMs` after T0. */
function reading(seq: number, offsetMs: number, x = 0.124, y = -0.051, z = 9.812): MotionSample {
  return { logId: 'test-log', seq, t: T0 + offsetMs, x, y, z };
}

/** Parse one CSV row into a record keyed by column name. */
function parse(row: string): Record<string, string> {
  const cells = row.split(',');
  expect(cells).toHaveLength(CSV_COLUMNS.length);
  return Object.fromEntries(CSV_COLUMNS.map((name, i) => [name, cells[i]!]));
}

/** Data rows of a CSV file, without the header. */
function dataRows(text: string): string[] {
  return text.slice(0, -2).split('\r\n').slice(1);
}

async function merged(fixes: Fix[], readings: MotionSample[]): Promise<string[]> {
  const rows: string[] = [];
  for await (const row of mergeByTime(fromArray(fixes), fromArray(readings))) rows.push(row);
  return rows;
}

describe('column layout (REQ-EXP-14, REQ-EXP-22, REQ-EXP-24)', () => {
  it('has the version 2 header, in order', () => {
    expect(CSV_HEADER).toBe(
      'type,t_ms,time_utc,lat,lon,alt_m,acc_m,spd_mps,hdg_deg,x_mps2,y_mps2,z_mps2,satellites,provider,flags,segment',
    );
  });

  it('keeps the twelve version 1 columns in their positions', () => {
    expect(CSV_COLUMNS.slice(0, 12)).toEqual([
      'type', 't_ms', 'time_utc', 'lat', 'lon', 'alt_m', 'acc_m', 'spd_mps', 'hdg_deg', 'x_mps2', 'y_mps2', 'z_mps2',
    ]);
  });
});

describe('version 2 columns (REQ-EXP-24)', () => {
  it('writes satellites, provider, flags and segment for a fix', () => {
    const row = parse(
      fixRow({ ...fixAt(0, 0, 0), satellites: 9, provider: 'fused', flags: ['SPEED_GATE', 'STOP'] }, 2),
    );
    expect(row.satellites).toBe('9');
    expect(row.provider).toBe('fused');
    expect(row.flags).toBe('SPEED_GATE;STOP');
    expect(row.segment).toBe('2');
  });

  it('leaves the new columns empty where nothing was reported, and for a reading', () => {
    const row = parse(fixRow(fixAt(0, 0, 0), 0));
    expect(row.satellites).toBe('');
    expect(row.provider).toBe('');
    expect(row.flags).toBe('');
    const readingRow = parse(motionRow(reading(0, 16), 1));
    expect(readingRow.satellites).toBe('');
    expect(readingRow.flags).toBe('');
    expect(readingRow.segment).toBe('1');
  });

  it('numbers a new segment at a gap over 60 s and at a pause', async () => {
    const fixes = [fixAt(0, 0, 0), fixAt(1, 1000, 0), fixAt(2, 200_000, 0)];
    const rows = await merged(fixes, []);
    expect(rows.map((r) => parse(r).segment)).toEqual(['0', '0', '1']);

    const paused: Fix[] = [fixAt(0, 0, 0), fixAt(1, 3000, 0)];
    const pausedRows: string[] = [];
    for await (const row of mergeByTime(fromArray(paused), fromArray([]), [{ from: T0 + 1000, to: T0 + 2000 }])) {
      pausedRows.push(row);
    }
    expect(pausedRows.map((r) => parse(r).segment)).toEqual(['0', '1']);
  });

  it('gives a reading inside a gap the segment before the gap', async () => {
    const fixes = [fixAt(0, 0, 0), fixAt(1, 200_000, 0)];
    const rows = await merged(fixes, [reading(100_000, 5)]);
    expect(rows.map((r) => parse(r).segment)).toEqual(['0', '0', '1']);
  });
});

describe('number formatting (REQ-EXP-16, plan D-5)', () => {
  it('uses the agreed precision for each unit', () => {
    expect(formatNumber(48.14860123, 7)).toBe('48.1486012');
    expect(formatNumber(212.44, 1)).toBe('212.4');
    expect(formatNumber(12.4, 2)).toBe('12.40');
    expect(formatNumber(0.1234, 3)).toBe('0.123');
  });

  it('writes an empty cell for a missing or non-finite value, never zero (REQ-GPS-7)', () => {
    expect(formatNumber(null, 1)).toBe('');
    expect(formatNumber(undefined, 1)).toBe('');
    expect(formatNumber(Number.NaN, 1)).toBe('');
    expect(formatNumber(Number.POSITIVE_INFINITY, 1)).toBe('');
  });

  it('uses a decimal point and no sign on a rounded zero', () => {
    expect(formatNumber(-0.0001, 3)).toBe('0.000');
    expect(formatNumber(-0.051, 3)).toBe('-0.051');
    expect(formatNumber(1000.5, 1)).toBe('1000.5');
  });
});

describe('a GPS fix row (REQ-EXP-12, REQ-EXP-15)', () => {
  it('fills the fix columns and leaves the reading columns empty', () => {
    const row = parse(fixRow(fixAt(0, 0, 0, { alt: 212.44, spd: 12.4, acc: 8, hdg: 271.5 }), 0));
    expect(row).toMatchObject({
      type: 'fix',
      t_ms: String(T0),
      time_utc: '2026-11-19T09:00:00.000Z',
      lat: '48.0000000',
      lon: '17.0000000',
      alt_m: '212.4',
      acc_m: '8.0',
      spd_mps: '12.40',
      hdg_deg: '271.5',
      x_mps2: '',
      y_mps2: '',
      z_mps2: '',
    });
  });

  it('leaves unreported fix values empty', () => {
    const row = parse(fixRow(fixAt(0, 0, 0), 0));
    expect(row).toMatchObject({ alt_m: '', spd_mps: '', hdg_deg: '' });
  });
});

describe('a reading row (REQ-EXP-12, REQ-EXP-15)', () => {
  it('fills the reading columns and leaves the fix columns empty', () => {
    const row = parse(motionRow(reading(0, 16), 0));
    expect(row).toMatchObject({
      type: 'motion',
      t_ms: String(T0 + 16),
      time_utc: '2026-11-19T09:00:00.016Z',
      lat: '',
      lon: '',
      alt_m: '',
      acc_m: '',
      spd_mps: '',
      hdg_deg: '',
      x_mps2: '0.124',
      y_mps2: '-0.051',
      z_mps2: '9.812',
    });
  });

  it('leaves an axis the device does not report empty (REQ-MOT-2)', () => {
    const row = parse(motionRow({ logId: 'test-log', seq: 0, t: T0, x: null, y: 0.3, z: null }, 0));
    expect(row).toMatchObject({ x_mps2: '', y_mps2: '0.300', z_mps2: '' });
  });

  it('gives the same instant in epoch ms and ISO UTC (REQ-EXP-15)', () => {
    const row = parse(motionRow(reading(0, 1_234), 0));
    expect(Date.parse(row.time_utc!)).toBe(Number(row.t_ms));
  });
});

describe('merging the two streams into time order (REQ-EXP-13)', () => {
  it('interleaves rows by their own times, not by stream', async () => {
    const rows = await merged(
      [fixAt(0, 0, 0), fixAt(1, 1000, 10)],
      [reading(0, 400), reading(1, 800), reading(2, 1_200)],
    );
    // fix@0, reading@400, reading@800, fix@1000, reading@1200
    expect(rows.map((r) => parse(r).type)).toEqual(['fix', 'motion', 'motion', 'fix', 'motion']);
  });

  it('places a fix before a reading at the same time', async () => {
    const rows = await merged([fixAt(0, 500, 0)], [reading(0, 500)]);
    expect(rows.map((r) => parse(r).type)).toEqual(['fix', 'motion']);
  });

  it('keeps the stored order within each stream', async () => {
    const rows = await merged(
      [fixAt(0, 0, 0), fixAt(1, 1000, 10)],
      [reading(0, 10, 1), reading(1, 20, 2), reading(2, 30, 3)],
    );
    const xs = rows.map((r) => parse(r).x_mps2).filter((v) => v !== '');
    expect(xs).toEqual(['1.000', '2.000', '3.000']);
  });

  it('writes readings that come before the first fix', async () => {
    const rows = await merged([fixAt(0, 1_000, 0)], [reading(0, 0), reading(1, 500)]);
    expect(rows.map((r) => parse(r).type)).toEqual(['motion', 'motion', 'fix']);
  });

  it('writes readings after the last fix', async () => {
    const rows = await merged([fixAt(0, 0, 0)], [reading(0, 500), reading(1, 900)]);
    expect(rows.map((r) => parse(r).type)).toEqual(['fix', 'motion', 'motion']);
  });

  it('handles a log with fixes but no readings (REQ-EXP-19)', async () => {
    const rows = await merged(straightRun(3, 10), []);
    expect(rows.map((r) => parse(r).type)).toEqual(['fix', 'fix', 'fix']);
  });

  it('handles a log with readings but no fixes', async () => {
    const rows = await merged([], [reading(0, 0), reading(1, 16)]);
    expect(rows.map((r) => parse(r).type)).toEqual(['motion', 'motion']);
  });

  it('yields nothing for an empty log', async () => {
    expect(await merged([], [])).toEqual([]);
  });
});

describe('the whole file (REQ-EXP-14, REQ-EXP-17)', () => {
  it('starts with the header and ends with a CRLF', async () => {
    const text = await renderCsv(fromArray(straightRun(2, 10)), fromArray([]));
    expect(text.split('\r\n')[0]).toBe(CSV_HEADER);
    expect(text.endsWith('\r\n')).toBe(true);
    // No bare LF anywhere: every line ends CRLF (D-4).
    expect(text).not.toMatch(/(^|[^\r])\n/);
  });

  it('writes the header alone for an empty log', async () => {
    const text = await renderCsv(fromArray([]), fromArray([]));
    expect(text).toBe(`${CSV_HEADER}\r\n`);
  });

  it('writes one data row per record', async () => {
    const text = await renderCsv(
      fromArray(straightRun(3, 10)),
      fromArray([reading(0, 100), reading(1, 200)]),
    );
    expect(dataRows(text)).toHaveLength(5);
  });

  it('never quotes or escapes a value, since none can contain a comma', async () => {
    const text = await renderCsv(
      fromArray(straightRun(5, 10, { alt: 200, spd: 10, acc: 4, hdg: 0 })),
      fromArray([reading(0, 100)]),
    );
    expect(text).not.toMatch(/["\\]/);
    for (const row of dataRows(text)) expect(row.split(',')).toHaveLength(CSV_COLUMNS.length);
  });

  it('writes times in UTC, with a Z suffix (D-10)', async () => {
    const text = await renderCsv(fromArray([fixAt(0, 0, 0)]), fromArray([]));
    const row = parse(dataRows(text)[0]!);
    expect(row.time_utc!.endsWith('Z')).toBe(true);
    expect(row.time_utc).toBe('2026-11-19T09:00:00.000Z');
  });
});

describe('scale: one hour at 60 readings a second', () => {
  it('writes every record of a long log in a few seconds', async () => {
    const fixes = straightRun(3_600, 12, { alt: 200, spd: 12, acc: 5, hdg: 90 });
    const readings = Array.from({ length: 3_600 * 60 }, (_, i) =>
      reading(i, i * 16, 0.12, -0.05, 9.81),
    );

    const started = performance.now();
    const text = await renderCsv(fromArray(fixes), fromArray(readings));
    const seconds = (performance.now() - started) / 1000;

    expect(dataRows(text)).toHaveLength(3_600 + 3_600 * 60);
    // Generous bound: this is a smoke check against accidental quadratic work.
    expect(seconds).toBeLessThan(10);
  }, 60_000);
});
