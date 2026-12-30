/**
 * Browser accelerometer source, shared by the PWA and the Android WebView.
 *
 * Uses `devicemotion`, which Chrome and the Android WebView deliver without
 * a permission prompt. Browsers stop delivering it while the page is hidden,
 * so readings are only logged while the screen is on; GPS keeps running in
 * the background on the APK regardless (see NativeLocationSource).
 */

import type { MotionSource, MotionSourceHandlers, RawMotionSample } from './MotionSource';

/**
 * Convert one event to a reading, or null if it carries no usable values (REQ-MOT-2).
 *
 * `accelerationIncludingGravity` is the raw accelerometer output. The
 * gravity-free `acceleration` is not used: it is missing on many devices,
 * and it is the raw signal that the log should keep.
 */
export function toRawSample(event: DeviceMotionEvent, now: number): RawMotionSample | null {
  const a = event.accelerationIncludingGravity;
  if (!a) return null;
  const x = a.x ?? null;
  const y = a.y ?? null;
  const z = a.z ?? null;
  if (x === null && y === null && z === null) return null;
  return { t: now, x, y, z };
}

export class WebMotionSource implements MotionSource {
  readonly kind = 'web';
  private listener: ((event: DeviceMotionEvent) => void) | null = null;

  constructor(
    private readonly target: Pick<Window, 'addEventListener' | 'removeEventListener'> | null =
      typeof window === 'undefined' ? null : window,
  ) {}

  async start(handlers: MotionSourceHandlers): Promise<void> {
    if (this.listener !== null || this.target === null) return;

    const listener = (event: DeviceMotionEvent) => {
      const sample = toRawSample(event, Date.now());
      if (sample) handlers.onSamples([sample]);
    };
    this.target.addEventListener('devicemotion', listener as EventListener);
    this.listener = listener;
  }

  async stop(): Promise<void> {
    if (this.listener === null || this.target === null) return;
    this.target.removeEventListener('devicemotion', this.listener as EventListener);
    this.listener = null;
  }
}
