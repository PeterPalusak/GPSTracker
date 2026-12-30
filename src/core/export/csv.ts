/**
 * CSV export of a log's GPS fixes and accelerometer readings (REQ-EXP-11…19).
 *
 * One file holds both streams. Each row is one record, placed at its own
 * time: the streams are not synchronised, so the accelerometer can have
 * many more rows than GPS. Rows are merged into time order as they are
 * read, so a long log never needs both streams in memory at once.
 *
 * Only UTC is written (see the plan, D-10): `t_ms` and `time_utc` describe the
 * same instant, and the device's time zone never appears in the file.
 *
 * Everything written is a number, an ISO time or a fixed token. No free
 * text is included, so no quoting or escaping is needed.
 */

import type { Fix, MotionSample } from '../types';

export const CSV_MIME = 'text/csv';
export const CSV_EXTENSION = 'csv';

/** RFC 4180 line ending (D-4). */
const EOL = '\r\n';

/** Column order is part of the file format (REQ-EXP-14). */
export const CSV_COLUMNS = [
  'type',
  't_ms',
  'time_utc',
  'lat',
  'lon',
  'alt_m',
  'acc_m',
  'spd_mps',
  'hdg_deg',
  'x_mps2',
  'y_mps2',
  'z_mps2',
] as const;

export const CSV_HEADER = CSV_COLUMNS.join(',');

/**
 * A decimal with fixed precision. Empty for a missing (null) or non-finite
 * value, so an absent reading is never written as zero (REQ-GPS-7).
 */
export function formatNumber(value: number | null | undefined, digits: number): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  const text = value.toFixed(digits);
  // A small negative rounds to "-0.000"; write the zero plainly.
  return Number(text) === 0 ? (0).toFixed(digits) : text;
}

/** Time as epoch ms and as ISO 8601 UTC, from the same integer instant (REQ-EXP-15). */
function timeColumns(t: number): [string, string] {
  const ms = Math.round(t);
  return [String(ms), new Date(ms).toISOString()];
}

export function fixRow(fix: Fix): string {
  const [tMs, iso] = timeColumns(fix.t);
  return [
    'fix',
    tMs,
    iso,
    formatNumber(fix.lat, 7),
    formatNumber(fix.lon, 7),
    formatNumber(fix.alt, 1),
    formatNumber(fix.acc, 1),
    formatNumber(fix.spd, 2),
    formatNumber(fix.hdg, 1),
    '',
    '',
    '',
  ].join(',');
}

export function motionRow(sample: MotionSample): string {
  const [tMs, iso] = timeColumns(sample.t);
  return [
    'motion',
    tMs,
    iso,
    '',
    '',
    '',
    '',
    '',
    '',
    formatNumber(sample.x, 3),
    formatNumber(sample.y, 3),
    formatNumber(sample.z, 3),
  ].join(',');
}

/** Iterate a list as an async sequence, so arrays and database streams merge the same way. */
export async function* fromArray<T>(items: readonly T[]): AsyncGenerator<T> {
  for (const item of items) yield item;
}

/**
 * Merge two time-ordered streams into one row sequence, in time order.
 *
 * Each stream must already be in time order, which holds because both are
 * stored in sequence order. Where a fix and a reading share a time, the fix
 * comes first (REQ-EXP-13).
 */
export async function* mergeByTime(
  fixes: AsyncIterable<Fix>,
  readings: AsyncIterable<MotionSample>,
): AsyncGenerator<string> {
  const fixIter = fixes[Symbol.asyncIterator]();
  const readingIter = readings[Symbol.asyncIterator]();

  let nextFix = await fixIter.next();
  let nextReading = await readingIter.next();

  while (!nextFix.done || !nextReading.done) {
    const takeReading =
      !nextReading.done && (nextFix.done === true || nextReading.value.t < nextFix.value.t);

    if (takeReading) {
      yield motionRow(nextReading.value);
      nextReading = await readingIter.next();
    } else {
      // Not reached with both streams exhausted: the loop condition rules it out.
      yield fixRow(nextFix.value as Fix);
      nextFix = await fixIter.next();
    }
  }
}

/**
 * The whole file as text: header, then one row per record, CRLF-terminated.
 *
 * A log with no readings gives fix rows only (REQ-EXP-19). A log with no
 * records at all gives the header alone.
 */
export async function renderCsv(
  fixes: AsyncIterable<Fix>,
  readings: AsyncIterable<MotionSample>,
): Promise<string> {
  const lines: string[] = [CSV_HEADER];
  for await (const row of mergeByTime(fixes, readings)) lines.push(row);
  return lines.join(EOL) + EOL;
}
