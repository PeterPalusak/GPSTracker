/**
 * The Export CSV button (REQ-NAV-5, REQ-EXP-11).
 *
 * Enabled only once the file is ready, so a tap never waits on storage.
 */

import type { CsvExportStatus } from '../../app/useCsvExport';

interface CsvExportButtonProps {
  status: CsvExportStatus;
  onShare: () => void;
}

export function csvButtonLabel(status: CsvExportStatus): string {
  switch (status) {
    case 'preparing':
      return 'Preparing CSV…';
    case 'failed':
      return 'CSV unavailable';
    default:
      return 'Share as CSV';
  }
}

export function CsvExportButton({ status, onShare }: CsvExportButtonProps) {
  return (
    <button type="button" class="btn btn-export" disabled={status !== 'ready'} onClick={onShare}>
      {csvButtonLabel(status)}
    </button>
  );
}
