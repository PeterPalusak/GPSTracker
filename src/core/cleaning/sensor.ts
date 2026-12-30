/**
 * The accelerometer check for stops (REQ-CLN-10).
 *
 * A stop is still when the acceleration magnitude barely changes across it.
 * Readings with a missing axis are skipped. With too few readings to judge,
 * the answer is null, which means the stop rests on GPS alone.
 */

import type { MotionSample } from '../types';
import * as C from './constants';

/**
 * A function that says whether the phone was still over [fromT, toT].
 * Samples are sorted once, so each query is a binary search plus a scan.
 */
export function motionStillFrom(
  samples: readonly MotionSample[],
): (fromT: number, toT: number) => boolean | null {
  const sorted = [...samples].sort((a, b) => a.t - b.t);

  return (fromT, toT) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid]!.t < fromT) lo = mid + 1;
      else hi = mid;
    }

    const magnitudes: number[] = [];
    for (let i = lo; i < sorted.length && sorted[i]!.t <= toT; i++) {
      const s = sorted[i]!;
      if (s.x !== null && s.y !== null && s.z !== null) {
        magnitudes.push(Math.hypot(s.x, s.y, s.z));
      }
    }
    if (magnitudes.length < C.STILL_MIN_SAMPLES) return null;

    const mean = magnitudes.reduce((sum, m) => sum + m, 0) / magnitudes.length;
    const variance =
      magnitudes.reduce((sum, m) => sum + (m - mean) * (m - mean), 0) / magnitudes.length;
    return Math.sqrt(variance) < C.STILL_SPREAD_MPS2;
  };
}
