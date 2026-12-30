/**
 * A motion source driven by tests, mirroring FakeLocationSource.
 */

import type { MotionSource, MotionSourceHandlers, RawMotionSample } from './MotionSource';

export class FakeMotionSource implements MotionSource {
  readonly kind = 'fake';
  private handlers: MotionSourceHandlers | null = null;

  startCount = 0;
  stopCount = 0;

  get running(): boolean {
    return this.handlers !== null;
  }

  async start(handlers: MotionSourceHandlers): Promise<void> {
    this.handlers = handlers;
    this.startCount += 1;
  }

  async stop(): Promise<void> {
    this.handlers = null;
    this.stopCount += 1;
  }

  emit(samples: readonly RawMotionSample[]): void {
    this.handlers?.onSamples(samples);
  }

  emitOne(sample: RawMotionSample): void {
    this.emit([sample]);
  }
}
