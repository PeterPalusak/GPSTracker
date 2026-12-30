import { describe, expect, it, vi } from 'vitest';
import { WebMotionSource, toRawSample } from './WebMotionSource';

/** A stand-in for the parts of DeviceMotionEvent the source reads. */
const motionEvent = (
  a: { x: number | null; y: number | null; z: number | null } | null,
): DeviceMotionEvent => ({ accelerationIncludingGravity: a }) as unknown as DeviceMotionEvent;

/** A window-like target that records its listeners. */
function fakeTarget() {
  const listeners = new Map<string, EventListener>();
  return {
    listeners,
    addEventListener: vi.fn((type: string, fn: EventListener) => listeners.set(type, fn)),
    removeEventListener: vi.fn((type: string) => listeners.delete(type)),
  };
}

describe('toRawSample', () => {
  it('maps the gravity-inclusive reading with the time it was delivered', () => {
    expect(toRawSample(motionEvent({ x: 0.1, y: -0.2, z: 9.8 }), 1234)).toEqual({
      t: 1234,
      x: 0.1,
      y: -0.2,
      z: 9.8,
    });
  });

  it('keeps an axis the device does not report as null', () => {
    expect(toRawSample(motionEvent({ x: null, y: 0.3, z: null }), 1)).toEqual({
      t: 1,
      x: null,
      y: 0.3,
      z: null,
    });
  });

  it('drops an event with no readings at all', () => {
    expect(toRawSample(motionEvent(null), 1)).toBeNull();
    expect(toRawSample(motionEvent({ x: null, y: null, z: null }), 1)).toBeNull();
  });
});

describe('WebMotionSource', () => {
  it('delivers each event as a single-element batch', async () => {
    const target = fakeTarget();
    const onSamples = vi.fn();
    await new WebMotionSource(target).start({ onSamples });

    target.listeners.get('devicemotion')!(motionEvent({ x: 1, y: 2, z: 3 }) as unknown as Event);
    expect(onSamples).toHaveBeenCalledTimes(1);
    expect(onSamples.mock.calls[0]![0]).toHaveLength(1);
  });

  it('does not deliver events that carry no readings', async () => {
    const target = fakeTarget();
    const onSamples = vi.fn();
    await new WebMotionSource(target).start({ onSamples });

    target.listeners.get('devicemotion')!(motionEvent(null) as unknown as Event);
    expect(onSamples).not.toHaveBeenCalled();
  });

  it('removes its listener on stop, and is idempotent', async () => {
    const target = fakeTarget();
    const source = new WebMotionSource(target);
    await source.start({ onSamples: () => {} });
    await source.stop();
    await source.stop();

    expect(target.removeEventListener).toHaveBeenCalledTimes(1);
    expect(target.listeners.size).toBe(0);
  });

  it('adds only one listener however often start is called', async () => {
    const target = fakeTarget();
    const source = new WebMotionSource(target);
    await source.start({ onSamples: () => {} });
    await source.start({ onSamples: () => {} });
    expect(target.addEventListener).toHaveBeenCalledTimes(1);
  });

  it('does nothing without a window, as in a non-browser test host', async () => {
    const source = new WebMotionSource(null);
    await expect(source.start({ onSamples: () => {} })).resolves.toBeUndefined();
    await expect(source.stop()).resolves.toBeUndefined();
  });
});
