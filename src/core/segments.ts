/**
 * Segments of a track: runs of fixes with no break between them (REQ-CLN-12).
 *
 * A break is a gap over GAP_MS between consecutive records, or a pause (D-S8).
 * The map draws no line across a break, and the CSV numbers its segments by
 * the same rule (REQ-EXP-24), so the two always agree.
 */

import { GAP_MS } from './cleaning/constants';
import type { PauseInterval } from './types';

/** Whether a break falls between two consecutive records. */
export function isBreak(
  prevT: number,
  curT: number,
  pauses: readonly PauseInterval[],
): boolean {
  if (curT - prevT > GAP_MS) return true;
  return pauses.some((p) => p.from < curT && (p.to ?? Infinity) > prevT);
}

/** The segment number of each record, starting at 0. Records must be in time order. */
export function segmentNumbers(
  fixes: readonly { t: number }[],
  pauses: readonly PauseInterval[] = [],
): number[] {
  const numbers: number[] = [];
  let segment = 0;
  fixes.forEach((fix, i) => {
    if (i > 0 && isBreak(fixes[i - 1]!.t, fix.t, pauses)) segment++;
    numbers.push(segment);
  });
  return numbers;
}

/** The records split at each break, in order. */
export function splitSegments<T extends { t: number }>(
  fixes: readonly T[],
  pauses: readonly PauseInterval[] = [],
): T[][] {
  const out: T[][] = [];
  const numbers = segmentNumbers(fixes, pauses);
  fixes.forEach((fix, i) => {
    if (numbers[i] !== numbers[i - 1]) out.push([]);
    out[out.length - 1]!.push(fix);
  });
  return out;
}
