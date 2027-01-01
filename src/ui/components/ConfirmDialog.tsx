/**
 * Confirmation for destructive actions (REQ-REC-12a, REQ-NAV-8a) and for
 * shutting the app down (REQ-NAV-38).
 *
 * Cancelling a ride and deleting a log are both irreversible, and both
 * are a single tap away on a mounted phone.
 *
 * While open, the dialog is on the dialog stack, so the Android back button
 * closes it without its action (REQ-NAV-37, D-B2).
 */

import { useEffect, useRef } from 'preact/hooks';
import { pushDialog } from '../dialogStack';

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  /** The safe choice. Defaults to "Keep". */
  dismissLabel?: string;
  /** True while the confirmed action runs: both buttons are disabled. */
  busy?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  dismissLabel = 'Keep',
  busy = false,
  onConfirm,
  onDismiss,
}: ConfirmDialogProps) {
  const dismissButton = useRef<HTMLButtonElement>(null);
  // The stack entry stays the same across renders; it calls the latest onDismiss.
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => pushDialog(() => dismissRef.current()), []);

  // The safe choice is the default option (REQ-NAV-38).
  useEffect(() => {
    dismissButton.current?.focus();
  }, []);

  return (
    <div class="scrim" onClick={onDismiss}>
      <div
        class="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        aria-busy={busy}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{title}</h2>
        <p>{message}</p>
        <div class="dialog-actions">
          {/* Dismiss first, so the destructive button is not under the
              thumb that just opened the dialog. */}
          <button type="button" class="btn" ref={dismissButton} disabled={busy} onClick={onDismiss}>
            {dismissLabel}
          </button>
          <button type="button" class="btn btn-danger" disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
