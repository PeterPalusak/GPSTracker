import { describe, expect, it, vi } from 'vitest';
import { backAction, handleBack, type Screen } from './backButton';

const OTHER_SCREENS: Screen[] = ['gps', 'performance', 'logs', 'settings'];

describe('backAction (REQ-NAV-37 to REQ-NAV-39, D-B2)', () => {
  it.each(OTHER_SCREENS)('goes Home from %s when no dialog is open', (screen) => {
    expect(backAction(screen, false)).toBe('go-home');
  });

  it.each(OTHER_SCREENS)('closes an open dialog on %s instead of going Home', (screen) => {
    expect(backAction(screen, true)).toBe('close-dialog');
  });

  it('asks to shut down on Home when no dialog is open', () => {
    expect(backAction('home', false)).toBe('ask-shutdown');
  });

  it('closes the Shutdown dialog on Home, as Cancel', () => {
    expect(backAction('home', true)).toBe('close-dialog');
  });
});

describe('handleBack', () => {
  function handlers(dialog: (() => void) | null = null) {
    return {
      topDialog: vi.fn(() => dialog),
      goHome: vi.fn(),
      askShutdown: vi.fn(),
    };
  }

  it('calls goHome only, from a screen other than Home', () => {
    const h = handlers();
    expect(handleBack('logs', h)).toBe('go-home');
    expect(h.goHome).toHaveBeenCalledOnce();
    expect(h.askShutdown).not.toHaveBeenCalled();
  });

  it('calls askShutdown only, on Home', () => {
    const h = handlers();
    expect(handleBack('home', h)).toBe('ask-shutdown');
    expect(h.askShutdown).toHaveBeenCalledOnce();
    expect(h.goHome).not.toHaveBeenCalled();
  });

  it('dismisses the open dialog and neither navigates nor asks', () => {
    const dismiss = vi.fn();
    const h = handlers(dismiss);
    expect(handleBack('gps', h)).toBe('close-dialog');
    expect(dismiss).toHaveBeenCalledOnce();
    expect(h.goHome).not.toHaveBeenCalled();
    expect(h.askShutdown).not.toHaveBeenCalled();
  });

  it('goes Home on the next press, once the dialog has closed', () => {
    let open: (() => void) | null = vi.fn(() => {
      open = null;
    });
    const h = { topDialog: () => open, goHome: vi.fn(), askShutdown: vi.fn() };
    expect(handleBack('gps', h)).toBe('close-dialog');
    expect(handleBack('gps', h)).toBe('go-home');
    expect(h.goHome).toHaveBeenCalledOnce();
  });
});
