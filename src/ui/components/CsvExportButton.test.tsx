import render from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { CsvExportButton, csvButtonLabel } from './CsvExportButton';

describe('Export CSV button (REQ-NAV-5, REQ-EXP-11)', () => {
  it('is enabled only once the file is ready', () => {
    const ready = render(<CsvExportButton status="ready" onShare={() => {}} />);
    const preparing = render(<CsvExportButton status="preparing" onShare={() => {}} />);
    const failed = render(<CsvExportButton status="failed" onShare={() => {}} />);
    const idle = render(<CsvExportButton status="idle" onShare={() => {}} />);

    expect(ready).not.toContain('disabled');
    expect(preparing).toContain('disabled');
    expect(failed).toContain('disabled');
    expect(idle).toContain('disabled');
  });

  it('says what it is doing', () => {
    expect(csvButtonLabel('ready')).toBe('Share as CSV');
    expect(csvButtonLabel('preparing')).toBe('Preparing CSV…');
    expect(csvButtonLabel('failed')).toBe('CSV unavailable');
  });
});
