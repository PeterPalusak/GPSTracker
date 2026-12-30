/**
 * The boundary between the recorder and the device's accelerometer.
 *
 * Deliberately parallel to `LocationSource`: the recorder does not know
 * whether samples come from the browser's motion events or from a native
 * sensor. The sensor is optional at runtime — a device without one simply
 * produces no samples, and the GPS log is unaffected.
 */

/** One reading as delivered by a source, before it is assigned to a log. */
export interface RawMotionSample {
  /** Epoch milliseconds, UTC. */
  t: number;
  /** Metres per second squared, including gravity, device axes. Null if not reported. */
  x: number | null;
  y: number | null;
  z: number | null;
}

export interface MotionSourceHandlers {
  /** Called with one or more readings. Single-element batches are normal. */
  onSamples(samples: readonly RawMotionSample[]): void;
}

export interface MotionSource {
  /** Identifies the implementation in diagnostics. */
  readonly kind: string;
  /** Begin delivering readings. Idempotent. */
  start(handlers: MotionSourceHandlers): Promise<void>;
  /** Stop delivering readings and release the sensor. Idempotent. */
  stop(): Promise<void>;
}
