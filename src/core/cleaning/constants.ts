/**
 * Thresholds for track cleaning (§12). All of them are provisional until the
 * cleaning has been run on a known route with a second receiver (REQ-CLN-15),
 * so they are held in one module and nowhere else.
 */

/** Route activities for the speed checks (REQ-SET-13, REQ-CLN-11). */
export const ROUTE_ACTIVITIES = ['walking', 'bicycle', 'car', 'motorbike'] as const;
export type RouteActivity = (typeof ROUTE_ACTIVITIES)[number];

/**
 * Version of the cleaning rules. Stored with the statistics, so that a change
 * to any rule here recalculates them on the next open (REQ-CLN-14).
 */
export const CLEANING_VERSION = 1;

/** Accuracy gate: a horizontal accuracy above this excludes the fix (REQ-CLN-3). */
export const ACCURACY_LIMIT_M = 30;

/** Extra allowance of the speed gate, on top of vmax × Δt (REQ-CLN-4). */
export const SPEED_GATE_SLACK_M = 30;

/** Number of accepted fixes whose median forms the speed gate's reference (REQ-CLN-4). */
export const REFERENCE_WINDOW = 10;

/**
 * Speed limit by activity, in metres per second (REQ-CLN-11).
 * Walking and bicycle are provisional; car and motorbike are decided.
 */
export const VMAX_MPS: Record<RouteActivity, number> = {
  walking: 30 / 3.6,
  bicycle: 60 / 3.6,
  car: 300 / 3.6,
  motorbike: 300 / 3.6,
};

/** Stop: minimum duration (REQ-CLN-6). */
export const STOP_MIN_MS = 60_000;

/** Stop: radius around the run's median position (REQ-CLN-6, REQ-CLN-8). */
export const STOP_RADIUS_M = 30;

/** A gap between consecutive records longer than this ends a segment (REQ-CLN-12). */
export const GAP_MS = 60_000;

/** Stale: identical consecutive positions needed (REQ-CLN-9). */
export const STALE_MIN_COUNT = 3;

/** Stale: the identical positions must span at least this long (REQ-CLN-9). */
export const STALE_MIN_SPAN_MS = 10_000;

/** Positions are compared at the stored precision of 7 decimal places (REQ-EXP-16). */
export const COORD_SCALE = 1e7;

/**
 * Accelerometer check (REQ-CLN-10): a stop is still when the spread (standard
 * deviation) of the acceleration magnitude over it is below this, in m/s².
 * Readings include gravity, so a phone at rest has a near-constant magnitude.
 * Provisional; set in the field test (phase 7).
 */
export const STILL_SPREAD_MPS2 = 0.5;

/** Readings needed before the accelerometer can judge a stop (REQ-CLN-10). */
export const STILL_MIN_SAMPLES = 5;
