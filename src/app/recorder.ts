/**
 * The recorder: joins the state machine, a location source and storage.
 *
 * Owns the consequences of a transition — creating a log, powering the
 * receiver down on pause, persisting fixes as they arrive — while the
 * legality of each transition stays in `core/recordingMachine`.
 */

import { AcquisitionGate } from '../core/acquisition';
import { FixRateMeter } from '../core/fixRate';
import { canApply, nextState, type RecordingEvent } from '../core/recordingMachine';
import {
  addFix,
  createAccumulator,
  finalise,
  type StatsAccumulator,
} from '../core/statistics';
import type {
  Fix,
  LogMeta,
  LogType,
  MotionSample,
  PauseInterval,
  RecordingState,
  SignalState,
  Stats,
  VehicleType,
} from '../core/types';
import { asFixProvider } from '../core/types';
import { ProvisionalGate } from '../core/cleaning/provisional';
import type { RouteActivity } from '../core/cleaning/constants';
import { activityForLog, computeTrackStats, type TrackStats } from '../core/trackStats';
import type { LogRepository } from '../data/logRepository';
import type {
  LocationErrorKind,
  LocationSource,
  RawFix,
} from '../platform/LocationSource';
import type { MotionSource, RawMotionSample } from '../platform/MotionSource';

/** No fix for this long means the signal is considered lost again. */
const SIGNAL_STALE_MS = 6_000;

/**
 * Accelerometer readings are written with each GPS batch, and also once this
 * many have queued. The cap bounds memory while no fix arrives (a tunnel, or
 * a long wait to acquire), when no GPS batch would trigger a write.
 */
const MOTION_FLUSH_SIZE = 500;

export interface RecorderSnapshot {
  recording: RecordingState;
  signal: SignalState;
  log: LogMeta | null;
  stats: Stats;
  /** Observed fixes per second (REQ-GPS-6), or null before it is known. */
  fixRateHz: number | null;
  pointCount: number;
  lastError: LocationErrorKind | null;
}

export interface RecorderOptions {
  repository: LogRepository;
  source: LocationSource;
  /**
   * Accelerometer, logged alongside the GPS fixes (REQ-MOT-1). Optional: a
   * recorder without one behaves exactly as a GPS-only logger.
   */
  motion?: MotionSource;
  /** Injectable clock, so tests do not depend on wall time. */
  now?: () => number;
  /**
   * The route activity chosen in Settings (REQ-SET-13), read when a log starts
   * and stops. Read through a function so that a change in Settings applies to
   * the next log without restarting the app. Defaults to car.
   */
  loadRouteActivity?: () => Promise<RouteActivity>;
}

type Listener = (snapshot: RecorderSnapshot) => void;
type FixListener = (fixes: readonly Fix[]) => void;

export interface StartOptions {
  type?: LogType;
  vehicle?: VehicleType;
}

export class Recorder {
  private readonly repo: LogRepository;
  private readonly source: LocationSource;
  private readonly motion: MotionSource | null;
  private readonly now: () => number;

  private recording: RecordingState = 'idle';
  private log: LogMeta | null = null;
  private pauses: PauseInterval[] = [];
  private acc: StatsAccumulator = createAccumulator();
  private seq = 0;
  /** Readings received but not yet written. Cleared at each start. */
  private motionBuffer: MotionSample[] = [];
  private motionSeq = 0;
  private readonly gate = new AcquisitionGate();
  /** Causal cleaning for the live panel only (plan §3.2). Stop uses computeTrackStats. */
  private liveGate = new ProvisionalGate('car');
  private readonly loadRouteActivity: () => Promise<RouteActivity>;
  private readonly meter = new FixRateMeter();
  private lastError: LocationErrorKind | null = null;

  private readonly listeners = new Set<Listener>();
  private readonly fixListeners = new Set<FixListener>();

  /**
   * Serialises writes. Fixes arrive on a synchronous callback but persisting
   * them is async; without a queue a burst could interleave and corrupt the
   * sequence numbering.
   */
  private writes: Promise<unknown> = Promise.resolve();

  constructor(options: RecorderOptions) {
    this.repo = options.repository;
    this.source = options.source;
    this.motion = options.motion ?? null;
    this.now = options.now ?? (() => Date.now());
    this.loadRouteActivity = options.loadRouteActivity ?? (async () => 'car');
  }

  // --- Observation ----------------------------------------------------------

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Hear each batch of fixes once it has been stored. The wanted-speed alert
   * runs on this, so it is live rather than waiting for Stop (§8).
   */
  subscribeFixes(listener: FixListener): () => void {
    this.fixListeners.add(listener);
    return () => this.fixListeners.delete(listener);
  }

  snapshot(): RecorderSnapshot {
    const now = this.now();
    return {
      recording: this.recording,
      signal: this.signalState(now),
      log: this.log,
      stats: this.currentStats(now),
      fixRateHz: this.recording === 'recording' ? this.meter.rate(now) : null,
      pointCount: this.seq,
      lastError: this.lastError,
    };
  }

  /** Type of the log currently open, or null when none is open. */
  get openLogType(): LogType | null {
    return this.recording === 'idle' ? null : (this.log?.type ?? null);
  }

  /** Resolves once every queued write has landed. For tests and for Stop. */
  async settled(): Promise<void> {
    await this.writes;
  }

  private signalState(now: number): SignalState {
    // Paused powers the receiver down (REQ-REC-7), so there is no signal
    // to report rather than a weak one.
    if (this.recording !== 'recording') return 'off';
    if (!this.gate.acquired) return 'acquiring';

    const since = this.meter.sinceLast(now);
    // Acquired, but nothing recently — a tunnel, or indoors (REQ-GPS-3).
    if (since === null || since > SIGNAL_STALE_MS) return 'acquiring';
    return 'tracking';
  }

  private currentStats(now: number): Stats {
    if (!this.log) return finalise(createAccumulator(), { startedAt: 0, endedAt: 0, pauses: [] });
    return finalise(this.acc, {
      startedAt: this.log.startedAt,
      endedAt: this.log.endedAt ?? now,
      pauses: this.pauses,
    });
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  // --- Commands -------------------------------------------------------------

  /** Begin a new log (REQ-REC-1). */
  async start(options: StartOptions = {}): Promise<LogMeta> {
    this.assertCanApply('START');

    const startedAt = this.now();
    this.log = await this.repo.createLog({
      startedAt,
      type: options.type,
      vehicle: options.vehicle,
    });
    this.liveGate = new ProvisionalGate(await this.activityFor(this.log));
    this.pauses = [];
    this.acc = createAccumulator();
    this.seq = 0;
    this.motionBuffer = [];
    this.motionSeq = 0;
    this.gate.reset();
    this.lastError = null;
    this.meter.reset();

    this.recording = nextState(this.recording, 'START')!;
    await this.source.start({
      onFixes: (fixes) => this.handleFixes(fixes),
      onError: (error) => this.handleError(error),
    });
    await this.startMotion();

    this.emit();
    return this.log;
  }

  /** Finish the log and save it (REQ-REC-5). Works from paused too (REQ-REC-6a). */
  async stop(): Promise<LogMeta | null> {
    this.assertCanApply('STOP');
    const log = this.log;
    if (!log) return null;

    await this.source.stop();
    await this.stopMotion();
    await this.settled();

    const endedAt = this.now();
    this.closeOpenPause(endedAt);

    const stats = await this.finishStats(log.id, {
      startedAt: log.startedAt,
      endedAt,
      pauses: this.pauses,
      activity: await this.activityFor(log),
    });

    await this.repo.setPauses(log.id, this.pauses);
    const finished = await this.repo.finaliseLog(log.id, {
      endedAt,
      status: 'finished',
      stats,
    });

    this.recording = nextState(this.recording, 'STOP')!;
    this.log = finished;
    this.emit();
    return finished;
  }

  /**
   * Record that the wanted-speed alert fired now (§8, REQ-ACC-149).
   * Ignored when no log is open.
   */
  async markAlert(): Promise<void> {
    const log = this.log;
    if (!log || this.recording !== 'recording') return;
    const at = this.now();
    await this.writes;
    await this.repo.addAlertMark(log.id, at);
    this.log = { ...log, alertMarks: [...(log.alertMarks ?? []), at] };
  }

  /** Pause and power the receiver down (REQ-REC-7). */
  async pause(): Promise<void> {
    this.assertCanApply('PAUSE');
    const log = this.log;
    if (!log) return;

    await this.source.stop();
    await this.stopMotion();
    await this.settled();

    this.pauses = [...this.pauses, { from: this.now(), to: null }];
    await this.repo.setPauses(log.id, this.pauses);

    this.recording = nextState(this.recording, 'PAUSE')!;
    this.meter.reset();
    this.emit();
  }

  /**
   * Resume into the same log (REQ-REC-9).
   *
   * The receiver was off, so acquisition starts again — the beginning of
   * the next section is not recorded until a fix returns (REQ-REC-9a).
   */
  async resume(): Promise<void> {
    this.assertCanApply('RESUME');
    const log = this.log;
    if (!log) return;

    this.closeOpenPause(this.now());
    await this.repo.setPauses(log.id, this.pauses);

    this.gate.reset();
    this.lastError = null;
    this.meter.reset();

    this.recording = nextState(this.recording, 'RESUME')!;
    await this.source.start({
      onFixes: (fixes) => this.handleFixes(fixes),
      onError: (error) => this.handleError(error),
    });
    await this.startMotion();

    this.emit();
  }

  /**
   * Discard the log entirely (REQ-REC-12, REQ-REC-13).
   *
   * Confirmation is the caller's responsibility — `requiresConfirmation`
   * in the state machine says which events need it.
   */
  async cancel(): Promise<void> {
    this.assertCanApply('CANCEL');
    const log = this.log;

    await this.source.stop();
    await this.stopMotion();
    await this.settled();

    if (log) await this.repo.deleteLog(log.id);

    this.recording = nextState(this.recording, 'CANCEL')!;
    this.log = null;
    this.pauses = [];
    this.acc = createAccumulator();
    this.seq = 0;
    this.motionBuffer = [];
    this.gate.reset();
    this.meter.reset();
    this.emit();
  }

  // --- Recovery -------------------------------------------------------------

  /**
   * Close a log left open by an interrupted session (REQ-REC-15…17).
   *
   * Called once at startup, before any recording begins. The log keeps
   * every position recorded up to the interruption and is marked
   * 'unfinished'; recording does not resume automatically.
   */
  async recoverInterrupted(): Promise<LogMeta | null> {
    const open = await this.repo.findOpenLog();
    if (!open) return null;

    const fixes = await this.repo.readPoints(open.id);

    // The interruption time is unknown; the last recorded fix is the best
    // evidence of when recording actually stopped.
    const endedAt = fixes.length > 0 ? fixes[fixes.length - 1]!.t : open.startedAt;

    const stats = await this.finishStats(open.id, {
      startedAt: open.startedAt,
      endedAt,
      pauses: open.pauses,
      activity: await this.activityFor(open),
    });

    return this.repo.finaliseLog(open.id, { endedAt, status: 'unfinished', stats });
  }

  // --- Statistics (§12) -----------------------------------------------------

  /** The route activity for a log: its vehicle if performance, else Settings. */
  private async activityFor(log: LogMeta): Promise<RouteActivity> {
    return activityForLog(log, await this.loadRouteActivity());
  }

  /**
   * Clean a log's stored fixes, write the flags back, and return its
   * statistics from the accepted fixes only (REQ-STAT-20).
   */
  private async finishStats(
    logId: string,
    opts: { startedAt: number; endedAt: number; pauses: readonly PauseInterval[]; activity: RouteActivity },
  ): Promise<TrackStats> {
    const fixes = await this.repo.readPoints(logId);
    const motion = await this.repo.readMotion(logId);
    const { stats, flags } = computeTrackStats(fixes, { ...opts, motion });
    await this.repo.setFlags(logId, fixes, flags);
    return stats;
  }

  // --- Internals ------------------------------------------------------------

  private assertCanApply(event: RecordingEvent): void {
    if (!canApply(this.recording, event)) {
      throw new Error(`Cannot ${event} while ${this.recording}`);
    }
  }

  private closeOpenPause(at: number): void {
    this.pauses = this.pauses.map((p) => (p.to === null ? { ...p, to: at } : p));
  }

  private async startMotion(): Promise<void> {
    if (!this.motion) return;
    await this.motion.start({
      onSamples: (samples) => this.handleMotion(samples),
    });
  }

  /**
   * Stop the accelerometer and write what it has buffered (REQ-MOT-7). Called before
   * the log is closed, so no reading can land after the log is finalised.
   */
  private async stopMotion(): Promise<void> {
    if (!this.motion) return;
    await this.motion.stop();
    this.flushMotion();
  }

  private handleMotion(raw: readonly RawMotionSample[]): void {
    if (this.recording !== 'recording' || !this.log) return;

    const logId = this.log.id;
    for (const sample of raw) {
      this.motionBuffer.push({
        logId,
        seq: this.motionSeq++,
        t: sample.t,
        x: sample.x,
        y: sample.y,
        z: sample.z,
      });
    }

    if (this.motionBuffer.length >= MOTION_FLUSH_SIZE) this.flushMotion();
  }

  /** Queue the buffered readings for writing, behind any pending GPS writes. */
  private flushMotion(): void {
    if (this.motionBuffer.length === 0) return;
    const batch = this.motionBuffer;
    this.motionBuffer = [];

    this.writes = this.writes
      .then(() => this.repo.appendMotion(batch))
      .catch(() => {
        /* As with fixes: a failed write must not break the chain. */
      });
  }

  private handleError(error: LocationErrorKind): void {
    this.lastError = error;
    this.emit();
  }

  private handleFixes(raw: readonly RawFix[]): void {
    // A batch can arrive just after Pause stopped the source; discard it
    // rather than writing positions into a paused log.
    if (this.recording !== 'recording' || !this.log) return;

    // Each GPS batch is a natural point to write the accelerometer readings (REQ-MOT-5)
    // gathered since the last one, so the two streams land together.
    this.flushMotion();

    const now = this.now();
    const accepted: RawFix[] = [];

    for (const fix of raw) {
      this.meter.mark(now);

      // REQ-GPS-1/REQ-GPS-2: nothing is recorded until the receiver has
      // genuinely acquired. The gate holds qualifying fixes back and
      // releases them together once it opens, so the first real satellite
      // fix is kept rather than clipped off the start of the ride.
      accepted.push(...this.gate.consider(fix));
    }

    if (accepted.length === 0) {
      this.emit();
      return;
    }

    this.lastError = null;

    const logId = this.log.id;
    const toStore: Fix[] = accepted.map((fix) => ({
      logId,
      seq: this.seq++,
      t: fix.t,
      lat: fix.lat,
      lon: fix.lon,
      alt: fix.alt,
      acc: fix.acc,
      spd: fix.spd,
      hdg: fix.hdg,
      satellites: fix.satellites ?? null,
      provider: asFixProvider(fix.provider),
      // Raw when recorded. Cleaning adds flags later, on Stop or on open (§12).
      flags: [],
    }));

    // The live panel shows what the causal rules accept so far (provisional).
    for (const fix of toStore) {
      if (this.liveGate.accept(fix)) addFix(this.acc, fix);
    }

    for (const listener of this.fixListeners) listener(toStore);

    // Committed as they arrive, never buffered (REQ-STO-2) — this is what
    // makes an interrupted ride recoverable.
    this.writes = this.writes
      .then(() => this.repo.appendFixes(logId, toStore))
      .catch(() => {
        /* A failed write must not break the chain for subsequent fixes. */
      });

    this.emit();
  }
}
