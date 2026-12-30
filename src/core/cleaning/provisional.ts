/**
 * The causal version of the cleaning rules, for the live panel (plan §3.2).
 *
 * While a log is recording, a fix can be judged only against the fixes before
 * it. So this gate uses the accuracy, source and speed rules against the last
 * accepted fix. It does not use the median reference or the stop rules, which
 * need the fixes after a point. Its figures are labelled provisional until Stop
 * (REQ-STAT-22).
 */

import { haversine } from '../geo';
import { MIN_SATELLITES } from '../acquisition';
import type { Fix } from '../types';
import * as C from './constants';
import type { RouteActivity } from './constants';

export class ProvisionalGate {
  private last: Fix | null = null;

  constructor(private readonly activity: RouteActivity) {}

  /** Whether the fix is accepted. Call in the order the fixes arrive. */
  accept(fix: Fix): boolean {
    if (fix.acc !== null && fix.acc > C.ACCURACY_LIMIT_M) return false;
    if (fix.provider === 'network') return false;
    if (fix.satellites !== null && fix.satellites !== undefined && fix.satellites < MIN_SATELLITES) {
      return false;
    }

    if (this.last) {
      const dt = Math.max(0, (fix.t - this.last.t) / 1000);
      const allowed = C.VMAX_MPS[this.activity] * dt + C.SPEED_GATE_SLACK_M;
      if (haversine(fix, this.last) > allowed) return false;
    }

    this.last = fix;
    return true;
  }

  reset(): void {
    this.last = null;
  }
}
