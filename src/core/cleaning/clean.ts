/**
 * Track cleaning (§12): flags suspect fixes and finds stops and gaps.
 *
 * A pure function. It never changes a stored fix (REQ-CLN-1); it returns the
 * flags for each fix, which the caller writes back, and the intervals that
 * statistics and exports read. The rules run in this order:
 *
 *   1. accuracy gate          (REQ-CLN-3)  ACC_HIGH
 *   2. source filter          (REQ-CLN-5)  SRC_NON_GNSS, SAT_LOW
 *   3. stale positions        (REQ-CLN-9)  STALE
 *   4. speed gate             (REQ-CLN-4)  SPEED_GATE
 *   5. stops of accepted fixes (REQ-CLN-6) STOP, then the accelerometer check (REQ-CLN-10)
 *   6. gaps between records   (REQ-CLN-8, REQ-CLN-12)
 *
 * Excluded fixes (ACC_HIGH, SRC_NON_GNSS, SAT_LOW, SPEED_GATE, STALE) are not
 * part of the cleaned track. STOP and STOP_CHECK annotate fixes that stay in it.
 */

import { haversine, type LatLon } from '../geo';
import { MIN_SATELLITES } from '../acquisition';
import type { CleaningFlag, Fix, PauseInterval } from '../types';
import * as C from './constants';
import type { RouteActivity } from './constants';

export interface CleaningInput {
  /** Stored fixes in `seq` order, as recorded. */
  fixes: readonly Fix[];
  /** Pause intervals of the log (REQ-STAT-15). */
  pauses: readonly PauseInterval[];
  /** Activity for the speed limit (REQ-SET-13). */
  activity: RouteActivity;
  /**
   * Whether the accelerometer was still over [fromT, toT] (REQ-CLN-10):
   * true if still, false if moving, null where there is no motion data.
   * Omitted is the same as null everywhere.
   */
  motionStill?: (fromT: number, toT: number) => boolean | null;
}

export interface TimeInterval {
  /** Epoch milliseconds, UTC. */
  fromT: number;
  toT: number;
}

/** A stop of accepted fixes (REQ-CLN-6). */
export interface StopRun extends TimeInterval {
  /** Sensor result for the stop (REQ-CLN-10): true still, null no data. */
  confirmed: boolean | null;
}

/** A gap longer than C.GAP_MS between consecutive records. */
export interface Gap extends TimeInterval {
  /**
   * 'pause'  — the log was paused across it (not signal loss).
   * 'stop'   — both ends are accepted and within the stop radius (REQ-CLN-8).
   * 'loss'   — signal loss (REQ-STAT-21).
   */
  kind: 'pause' | 'stop' | 'loss';
  /** Sensor result for a 'stop' gap (REQ-CLN-10). Null for other kinds. */
  confirmed: boolean | null;
}

export interface CleaningResult {
  /** Flags for each input fix, in input order. */
  flags: CleaningFlag[][];
  /** For each input fix: true when no exclusion flag applies. */
  accepted: boolean[];
  /** Stops of accepted fixes, in time order (REQ-CLN-6). */
  stops: StopRun[];
  /** Gaps over C.GAP_MS between consecutive records, in time order. */
  gaps: Gap[];
}

const EXCLUDING: readonly CleaningFlag[] = ['ACC_HIGH', 'SRC_NON_GNSS', 'SAT_LOW', 'SPEED_GATE', 'STALE'];

/** Median of a list of numbers. Assumes a non-empty list. */
function median(sorted: readonly number[]): number {
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Median latitude and longitude of a set of positions that grows one point
 * at a time, kept as two sorted arrays so each median is O(1) to read.
 */
class RunningMedian {
  private readonly lats: number[] = [];
  private readonly lons: number[] = [];

  add(p: LatLon): void {
    insertSorted(this.lats, p.lat);
    insertSorted(this.lons, p.lon);
  }

  centre(): LatLon {
    return { lat: median(this.lats), lon: median(this.lons) };
  }
}

function insertSorted(list: number[], value: number): void {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]! < value) lo = mid + 1;
    else hi = mid;
  }
  list.splice(lo, 0, value);
}

function sameStoredPosition(a: Fix, b: Fix): boolean {
  return (
    Math.round(a.lat * C.COORD_SCALE) === Math.round(b.lat * C.COORD_SCALE) &&
    Math.round(a.lon * C.COORD_SCALE) === Math.round(b.lon * C.COORD_SCALE)
  );
}

function overlapsPause(from: number, to: number, pauses: readonly PauseInterval[]): boolean {
  return pauses.some((p) => p.from < to && (p.to ?? Infinity) > from);
}

export function clean(input: CleaningInput): CleaningResult {
  const { fixes, pauses, activity, motionStill } = input;
  const n = fixes.length;
  const flags: CleaningFlag[][] = fixes.map(() => []);
  const excluded = new Array<boolean>(n).fill(false);
  const exclude = (i: number, flag: CleaningFlag): void => {
    flags[i]!.push(flag);
    excluded[i] = true;
  };

  // 1. Accuracy gate. Fixes with no accuracy value are not judged (REQ-CLN-3).
  for (let i = 0; i < n; i++) {
    const acc = fixes[i]!.acc;
    if (acc !== null && acc > C.ACCURACY_LIMIT_M) exclude(i, 'ACC_HIGH');
  }

  // 2. Source filter. A value that is not reported is not judged (REQ-CLN-5).
  for (let i = 0; i < n; i++) {
    const f = fixes[i]!;
    if (f.provider === 'network') exclude(i, 'SRC_NON_GNSS');
    if (f.satellites !== null && f.satellites !== undefined && f.satellites < MIN_SATELLITES) {
      exclude(i, 'SAT_LOW');
    }
  }

  // 3. Stale positions: runs of identical positions that span a real time (REQ-CLN-9).
  // A run is broken by an excluded fix, so it is judged on the fixes that remain.
  for (let i = 0; i < n; ) {
    if (excluded[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < n && !excluded[j + 1] && sameStoredPosition(fixes[j + 1]!, fixes[i]!)) j++;
    const count = j - i + 1;
    if (count >= C.STALE_MIN_COUNT && fixes[j]!.t - fixes[i]!.t >= C.STALE_MIN_SPAN_MS) {
      for (let k = i; k <= j; k++) exclude(k, 'STALE');
    }
    i = j + 1;
  }

  // 4. Speed gate (REQ-CLN-4). Only fixes still standing are judged; a fix
  // that fails does not enter the reference window.
  //
  // The reference is the median of the window, so one bad fix cannot move it.
  // But a median of ten fixes lags a moving vehicle, by about half the window's
  // duration. The allowance covers that lag, using the window's own speed: the
  // median of its step speeds, capped at the limit. A single far fix barely
  // moves that median, so it cannot widen the allowance for the fixes after it.
  // Δt is measured from the newest accepted fix.
  const window: { lat: number; lon: number; t: number }[] = [];
  const vmax = C.VMAX_MPS[activity];
  for (let i = 0; i < n; i++) {
    if (excluded[i]) continue;
    const f = fixes[i]!;
    if (window.length > 0) {
      const ref = new RunningMedian();
      for (const w of window) ref.add(w);
      const newest = window[window.length - 1]!;
      const times = window.map((w) => w.t).sort((a, b) => a - b);
      const lagS = Math.max(0, (newest.t - median(times)) / 1000);
      const stepSpeeds: number[] = [];
      for (let k = 1; k < window.length; k++) {
        const dtStep = (window[k]!.t - window[k - 1]!.t) / 1000;
        if (dtStep > 0) stepSpeeds.push(haversine(window[k - 1]!, window[k]!) / dtStep);
      }
      stepSpeeds.sort((a, b) => a - b);
      const windowSpeed = stepSpeeds.length > 0 ? Math.min(vmax, median(stepSpeeds)) : 0;
      const dt = Math.max(0, (f.t - newest.t) / 1000);
      const allowed = vmax * dt + windowSpeed * lagS + C.SPEED_GATE_SLACK_M;
      if (haversine(f, ref.centre()) > allowed) {
        exclude(i, 'SPEED_GATE');
        continue;
      }
    }
    window.push({ lat: f.lat, lon: f.lon, t: f.t });
    if (window.length > C.REFERENCE_WINDOW) window.shift();
  }

  // 5. Stops of accepted fixes (REQ-CLN-6). A run grows while each new fix lies
  // within the stop radius of the median of the run so far. A run that lasts
  // less than the minimum is dropped, and the search resumes one fix later.
  const accepted = excluded.map((e) => !e);
  const acc: number[] = [];
  for (let i = 0; i < n; i++) if (accepted[i]) acc.push(i);

  const runs: { first: number; last: number }[] = [];
  for (let a = 0; a < acc.length; ) {
    const med = new RunningMedian();
    med.add(fixes[acc[a]!]!);
    let b = a;
    while (b + 1 < acc.length) {
      const cand = fixes[acc[b + 1]!]!;
      if (haversine(cand, med.centre()) > C.STOP_RADIUS_M) break;
      med.add(cand);
      b++;
    }
    const first = fixes[acc[a]!]!;
    const last = fixes[acc[b]!]!;
    if (last.t - first.t >= C.STOP_MIN_MS) {
      runs.push({ first: acc[a]!, last: acc[b]! });
      a = b + 1;
    } else {
      a++;
    }
  }

  // Sensor check for each run (REQ-CLN-10). A run that the sensor shows moving
  // is not applied: its fixes keep their normal statistics and get STOP_CHECK.
  const stops: StopRun[] = [];
  for (const run of runs) {
    const fromT = fixes[run.first]!.t;
    const toT = fixes[run.last]!.t;
    const still = motionStill ? motionStill(fromT, toT) : null;
    if (still === false) {
      for (let k = run.first; k <= run.last; k++) {
        if (accepted[k]) flags[k]!.push('STOP_CHECK');
      }
      continue;
    }
    for (let k = run.first; k <= run.last; k++) {
      if (accepted[k]) flags[k]!.push('STOP');
    }
    stops.push({ fromT, toT, confirmed: still });
  }

  // 6. Gaps between consecutive records (REQ-CLN-8, REQ-CLN-12).
  const gaps: Gap[] = [];
  for (let i = 1; i < n; i++) {
    const prev = fixes[i - 1]!;
    const cur = fixes[i]!;
    if (cur.t - prev.t <= C.GAP_MS) continue;
    if (overlapsPause(prev.t, cur.t, pauses)) {
      gaps.push({ fromT: prev.t, toT: cur.t, kind: 'pause', confirmed: null });
      continue;
    }
    if (accepted[i - 1] && accepted[i] && haversine(prev, cur) <= C.STOP_RADIUS_M) {
      const still = motionStill ? motionStill(prev.t, cur.t) : null;
      if (still === false) {
        // The sensor shows motion across the gap, so it is signal loss, and
        // both ends are marked for the check.
        for (const k of [i - 1, i]) {
          if (!flags[k]!.includes('STOP_CHECK')) flags[k]!.push('STOP_CHECK');
        }
        gaps.push({ fromT: prev.t, toT: cur.t, kind: 'loss', confirmed: null });
      } else {
        gaps.push({ fromT: prev.t, toT: cur.t, kind: 'stop', confirmed: still });
      }
      continue;
    }
    gaps.push({ fromT: prev.t, toT: cur.t, kind: 'loss', confirmed: null });
  }

  return { flags, accepted, stops, gaps };
}

/** Whether a flag excludes a fix from the cleaned track. */
export function isExcludingFlag(flag: CleaningFlag): boolean {
  return EXCLUDING.includes(flag);
}
