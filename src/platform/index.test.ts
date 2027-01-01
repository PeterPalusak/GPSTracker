import { describe, expect, it, vi } from 'vitest';
import { exitApp, isNativePlatform, onBackButton } from './index';

describe('Android back button in the browser build (D-B1)', () => {
  it('is not native in the test environment', () => {
    expect(isNativePlatform()).toBe(false);
  });

  it('registers no back-button listener and never calls the handler', async () => {
    const handler = vi.fn();
    const dispose = await onBackButton(handler);
    expect(typeof dispose).toBe('function');
    dispose();
    expect(handler).not.toHaveBeenCalled();
  });

  it('does nothing on exit', async () => {
    await expect(exitApp()).resolves.toBeUndefined();
  });
});
