import { beforeEach, describe, expect, it } from 'vitest';
import { pushDialog, resetDialogStack, topDialog } from './dialogStack';

beforeEach(() => resetDialogStack());

describe('dialog stack (D-B2)', () => {
  it('is empty when no dialog is open', () => {
    expect(topDialog()).toBeNull();
  });

  it('returns the newest dialog', () => {
    const first = () => {};
    const second = () => {};
    pushDialog(first);
    pushDialog(second);
    expect(topDialog()).toBe(second);
  });

  it('is empty again once the dialog is removed', () => {
    const remove = pushDialog(() => {});
    remove();
    expect(topDialog()).toBeNull();
  });

  it('keeps the newest dialog on top when an older one is removed first', () => {
    const first = () => {};
    const second = () => {};
    const removeFirst = pushDialog(first);
    const removeSecond = pushDialog(second);
    removeFirst();
    expect(topDialog()).toBe(second);
    removeSecond();
    expect(topDialog()).toBeNull();
  });

  it('removes only its own entry when removed twice', () => {
    const first = () => {};
    pushDialog(first);
    const remove = pushDialog(() => {});
    remove();
    remove();
    expect(topDialog()).toBe(first);
  });
});
