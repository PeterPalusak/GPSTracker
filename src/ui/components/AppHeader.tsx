/**
 * The header of every screen (REQ-NAV-22, REQ-NAV-33).
 *
 * The title is text, not a control. The Home icon is the only way back to
 * the Home screen, and it is absent on the Home screen itself.
 */

interface AppHeaderProps {
  title: string;
  /** Present on every screen except Home. */
  onHome?: (() => void) | undefined;
}

export function AppHeader({ title, onHome }: AppHeaderProps) {
  return (
    <header class="app-bar">
      {onHome && (
        <button type="button" class="home-btn" aria-label="Home" title="Home" onClick={onHome}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path
              d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"
              fill="currentColor"
            />
          </svg>
        </button>
      )}
      <h1>{title}</h1>
    </header>
  );
}
