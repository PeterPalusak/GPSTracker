# Android back button: requirements and implementation plan

Status: **implemented 2027-01-01 (B0 to B4 done, B5 partly done).** Tests, type check and build pass. The device check on the APK is still open (§7, B5).

Scope: the Android back button returns to the Home screen from every other screen. On the Home screen it asks "Do you want to shut down?" with **Cancel** (default) and **Shutdown**. Shutdown saves the running log, if there is one, and closes the app.

Requirement IDs continue from the existing sequence (REQ-NAV-37 onward). The new requirements below go into `Requirements.md` §4.0, after REQ-NAV-36, once approved (Phase B4). This follows the pattern of `Add_Home_Screen_Plan.md`.

---

## 1. Current state (from the code, 2027-01-01)

| Item | Where | Today |
|---|---|---|
| Android back button | `src/` and `android/app/src/main/java/.../MainActivity.java` | Not handled. No `backButton` listener and no `exitApp` call anywhere. `MainActivity` is a plain `BridgeActivity`. The Capacitor default applies, so back on any screen leaves the app. Confirm on the device before Phase B1. |
| Browser history | `src/` | Not used. No `pushState` or `popstate`. The only way between screens is the Home icon. |
| Screen state | `src/ui/App.tsx` | `screen` state (`Screen` type) with no history. `goHome()` clears the notice and sets `'home'`. |
| Stopping a log | `src/app/recorder.ts` `stop()` | Waits for pending writes (`settled()`), saves the log as `finished` (REQ-REC-5), and works from paused (REQ-REC-6a). It calls `source.stop()`, and `NativeLocationSource.stop()` removes the BackgroundGeolocation watcher (`src/platform/NativeLocationSource.ts:119`). |
| Cancelling a log | `src/app/recorder.ts` `cancel()` | Deletes the log. Not used by Shutdown (see REQ-NAV-40). |
| Confirm dialog | `src/ui/components/ConfirmDialog.tsx` | Fixed "Keep" button. Used by `MainScreen` (Discard ride) and `LogListScreen` (delete). Tapping the backdrop calls `onDismiss`. |
| Capacitor App plugin | `@capacitor/app` ^8.1.2 in `package.json` | Already installed and already used for the resume event (`onAppResume` in `src/platform/index.ts`). `addListener('backButton')` and `exitApp()` are in the installed type definitions. |

Important Capacitor detail (`node_modules/@capacitor/app/dist/esm/definitions.d.ts`): listening for `backButton` disables the default back behaviour. Every back press must then be handled in the app, and `App.exitApp()` is the only way to close it.

---

## 2. Requirements update

### 2.1 New requirements: Android back button

Add after REQ-NAV-36 in `Requirements.md` §4.0.

| ID | Requirement |
|---|---|
| REQ-NAV-37 | On every screen other than Home, the Android back button shall do what the Home icon does (REQ-NAV-22): it shall show the Home screen. It shall not stop, pause or resume a log (REQ-NAV-30). If a confirmation dialog is open on that screen (for example Discard ride or Delete log), the back button shall first close the dialog without its action, as the dialog's dismiss button does. The next back press then shows Home. This applies to the APK build only (D-B1). |
| REQ-NAV-38 | On the Home screen, the Android back button shall open a dialog that asks **"Do you want to shut down?"** and offers two buttons: **Cancel**, which is the default option, and **Shutdown**. The question is asked every time, whether or not a log is open. |
| REQ-NAV-39 | **Cancel** shall close the dialog and leave the app on the Home screen. It shall not start, stop, pause or change any log. The dialog is also closed without effect by the Android back button and by a tap outside it. The dialog's Cancel is not the recording Cancel control (REQ-REC-12). |
| REQ-NAV-40 | **Shutdown** shall first stop the open log, if there is one, as the Stop control does (REQ-REC-5). The log is saved, not discarded (REQ-REC-12). Only after the log is saved shall the app close. While the log is being saved, the dialog's buttons and the Android back button shall have no effect. If the log cannot be saved, the app shall not close; it shall show an error on the Home screen and stay open. |

### 2.2 Amendments to existing requirements

| ID | Current wording (summary) | Amended wording |
|---|---|---|
| REQ-NAV-22 | The Home icon "is the only way to move between screens." | Together with the Android back button (REQ-NAV-37), the Home icon is the only way to move between screens. |
| REQ-NAV-33 | "Only the Home icon returns to the Home screen (REQ-NAV-22)." | "The Home icon and the Android back button return to the Home screen (REQ-NAV-22, REQ-NAV-37)." |
| §4.0 intro | "Only the Home icon moves between screens." | "The Home icon and the Android back button move between screens, and both go to Home." |
| D-H2 (`Add_Home_Screen_Plan.md` §5) | Screens move only through Home. | Still true: back goes to Home, not to another screen. No change needed. |
| Phase 10 (`Implementation_Plan.md` line 244) | Back must navigate between screens rather than exit. | Consistent with this plan, which adds the shutdown question on Home. No change needed. |

Behaviour change the user will notice: from the Home screen, back no longer closes the app. It asks, and only **Shutdown** closes it.

---

## 3. Design

### 3.1 Native back-button listener

- `src/platform/index.ts`: add `onBackButton(handler): Promise<() => void>` and `exitApp(): Promise<void>`. Both follow the `onAppResume` pattern: on the web, `onBackButton` returns a no-op disposer, and `exitApp` does nothing.
- The native side calls `App.addListener('backButton', ...)` and `App.exitApp()` from `@capacitor/app`, through a dynamic import as in `onAppResume`.
- No change to `MainActivity.java` or `AndroidManifest.xml` is expected.

### 3.2 Which action a back press causes

New file `src/app/backButton.ts`. It is pure, with no Preact, no storage and no platform APIs, like `entryStart.ts`.

```ts
export type BackAction = 'close-dialog' | 'go-home' | 'ask-shutdown';

/** What the Android back button does (REQ-NAV-37 to REQ-NAV-39, D-B2). */
export function backAction(screen: Screen, dialogOpen: boolean): BackAction {
  if (dialogOpen) return 'close-dialog';
  return screen === 'home' ? 'ask-shutdown' : 'go-home';
}
```

| Screen | A dialog is open | Back press does |
|---|---|---|
| Any screen other than Home | no | go to Home (REQ-NAV-37) |
| Any screen other than Home | yes (Discard ride, Delete log) | close the dialog without its action (REQ-NAV-37, D-B2) |
| Home | no | open the Shutdown dialog (REQ-NAV-38) |
| Home | yes (the Shutdown dialog) | close it, as Cancel (REQ-NAV-39) |

"A dialog is open" comes from the dialog stack in §3.6, so the Shutdown dialog and the screens' own dialogs are handled by one rule.

The `Screen` type is currently declared in `App.tsx`. Move it to `src/app/backButton.ts` (and re-export it from `App.tsx`), so `src/app/` does not import from `src/ui/`.

### 3.3 Wiring in the shell (`src/ui/App.tsx`)

- New state: `shutdownAsked` (boolean) and `shutting` (boolean, true while a log is being saved).
- Capacitor's `addListener` is asynchronous. Registering and removing the listener each time `screen` changes would race. So keep the latest `screen` in a ref, register the listener once in an effect (`[]` dependencies), and read the ref inside the handler.
- Handler: `switch (backAction(ref.screen, topDialog() !== null))`:
  - `close-dialog`: call the top dialog's dismiss function (§3.6). For the Shutdown dialog this is Cancel, which does nothing while `shutting` is true.
  - `go-home`: call the existing `goHome()` (clears the notice, sets `'home'`).
  - `ask-shutdown`: set `shutdownAsked` to true.
- Wrap the handler body in try/catch, so a JavaScript error cannot leave the user unable to leave the app.
- Render `ConfirmDialog` only when `screen === 'home' && shutdownAsked`.

### 3.4 Shutdown (new file `src/app/shutdown.ts`)

```ts
export type ShutdownResult = { ok: true } | { ok: false; error: string };

/** Save the open log, then close the app (REQ-NAV-40). */
export async function shutDown(deps: {
  isRecording: () => boolean;   // from recorder.snapshot(), read at press time
  stop: () => Promise<unknown>; // recorder.stop()
  exit: () => Promise<void>;    // platform exitApp()
}): Promise<ShutdownResult>
```

- If a log is open (`recording` is `'recording'` or `'paused'`), await `stop()`. If it throws, return `{ ok: false, error }` and do not call `exit()`.
- Then await `exit()`.
- Read the state from `recorder.snapshot()` when Shutdown is pressed, not from React state, so a stale value cannot skip the save.
- `stop()` from paused is allowed (REQ-REC-6a). A second `source.stop()` call is safe, because `NativeLocationSource.stop()` returns early when there is no watcher (`NativeLocationSource.ts:121`).
- In `App.tsx`, the Shutdown button sets `shutting`, calls `shutDown`, and on failure clears `shutting` and `shutdownAsked`, sets the notice, and refreshes the log list. On success nothing more is needed, because the app closes.

### 3.5 The dialog (reuse `ConfirmDialog`)

- Add an optional `dismissLabel` prop to `ConfirmDialog`, defaulting to `'Keep'`. `MainScreen` and `LogListScreen` stay unchanged.
- Content, as proposed (see D-B4 for the wording):
  - Title and question: **Do you want to shut down?**
  - Message: *A log that is running is saved first.*
  - Buttons: **Cancel** (`dismissLabel`, first, focused on open) and **Shutdown** (`confirmLabel`, styled as danger).
- The backdrop tap calls `onDismiss`, which is Cancel (REQ-NAV-39).
- While `shutting` is true, both buttons are disabled and `onDismiss` does nothing, so a second tap, a backdrop tap or a back press cannot interrupt the save.

### 3.6 Dialogs on other screens (D-B2 (a): back closes the dialog first)

`MainScreen` (Discard ride) and `LogListScreen` (delete log) keep their dialog state locally, so the shell cannot see it. Instead of lifting that state into the shell, each open `ConfirmDialog` registers its dismiss function:

- New file `src/ui/dialogStack.ts`: a small module-level stack with `pushDialog(dismiss): () => void` (returns the remove function) and `topDialog(): (() => void) | null`.
- `ConfirmDialog` calls `pushDialog(onDismiss)` in an effect while it is mounted and removes itself on unmount. Keep a ref to the latest `onDismiss`, so a re-render does not reorder the stack.
- The shell's back handler asks `topDialog()` first (§3.3). If a dialog is open, back calls its dismiss function: Keep for Discard ride and Delete log, and Cancel for Shutdown. Nothing is deleted or stopped.
- Every dialog in the app is a `ConfirmDialog`, so this covers all three without changes to `MainScreen` or `LogListScreen`. A future dialog gets the same behaviour if it uses `ConfirmDialog`.
- Tests must clear the stack between cases (export a `resetDialogStack()` for tests only), or unmount properly, so one test's dialog does not affect the next.

### 3.7 Browser (PWA)

The browser has no Android back button, and the app pushes no history entries. So the PWA is unchanged, and the Shutdown dialog cannot be reached there. See D-B1.

---

## 4. Implementation phases

Each phase ends with `npx vitest run`, `npx tsc --noEmit -p .` and `npx vite build` (output outside the repo, as before). The APK checks need `npx cap sync android` and a device, which cannot be done here.

| Phase | Work | Tests and checks | Depends on |
|---|---|---|---|
| **B0** | Confirm D-B1 to D-B4 (§5). | Done 2027-01-01. | User |
| **B1** | Back to Home from every non-Home screen. `onBackButton` and `exitApp` in `platform/index.ts`. `backAction` in `src/app/backButton.ts`. `Screen` type moved. `dialogStack.ts`, with `ConfirmDialog` registering itself (§3.6). Listener in `App.tsx` via the ref. | `backButton.test.ts`: every row of the table in §3.2. `dialogStack` tests: push, remove, top is the latest, remove out of order. `App.test.tsx`: back from each of gps, performance, logs and settings shows Home; the log state is unchanged (no `stop` or `start` call); the web build registers no listener. With Discard ride open on GPS Tracker, back closes the dialog, the log is not discarded and the screen stays; a second back shows Home. The same for Delete log on Logs. | B0 |
| **B2** | Shutdown question on Home. `dismissLabel` on `ConfirmDialog`. Cancel, backdrop tap and second back press close it with no effect. | `App.test.tsx`: back on Home opens the dialog; Cancel leaves Home and calls no recorder method; back again closes it; backdrop tap closes it; the dialog shows with a log open and without. `components.test.tsx`: `ConfirmDialog` default still says "Keep". | B1 |
| **B3** | Shutdown. `src/app/shutdown.ts`. Save, then close; keep open on failure; buttons disabled while saving. | `shutdown.test.ts`: with a recording log, `stop` runs before `exit`; with a paused log, `stop` runs; with no log, `stop` is not called and `exit` runs; when `stop` throws, `exit` is not called and the error is returned. `App.test.tsx`: Shutdown shows the error and stays open when `stop` fails; a second press during saving does nothing. | B2 |
| **B4** | Documentation. Amend `Requirements.md` (§4.0 intro, REQ-NAV-22, REQ-NAV-33; new REQ-NAV-37 to REQ-NAV-40). Add an implementation-log entry to this file. | Read-through for consistent IDs. | B1 to B3 |
| **B5** | Verification. Full test run, type check, build. `npx cap sync android` and an APK build. Device checks (§4.1). | Results reported with counts. | B1 to B4 |

### 4.1 Device checks (APK, Phase B5)

1. Back from GPS Tracker, Performance, Logs and Settings goes to Home. Nothing stops, starts or pauses.
1a. With Discard ride open on GPS Tracker, back closes the dialog and the ride continues. The same for Delete log on Logs: the log is kept.
2. With a recording running, back on Home → Cancel. The recording continues, and the Home status line still says "Recording".
3. With a recording running, back on Home → Shutdown. The app closes. Reopening shows the log in Logs as **finished**, not "unfinished" (REQ-REC-16), and the persistent notification is gone.
4. Same as 3 with a paused log.
5. Same as 3 with a performance log running.
6. Back on Home with no log open: the dialog appears; Shutdown closes the app without error.
7. Confirm what back did before this change (the Capacitor default), so the change is recorded accurately in the log.

---

## 5. Decisions (confirmed 2027-01-01)

| ID | Question | Decision (2027-01-01) |
|---|---|---|
| D-B1 | Should the browser (PWA) build also map browser back to Home? | **No, APK only.** The request says "android back button". The PWA would need pushed history entries and a separate back rule. Browser back stays as it is. |
| D-B2 | A screen's own dialog (Discard ride, delete log) is open and back is pressed. | **(a) Back closes that dialog first, with no action** (Android convention), and the next back goes Home. Implemented with the dialog stack in §3.6. Added to REQ-NAV-37. |
| D-B3 | Shutdown fails to save the log. | **Stay open, show the error, and do not close.** Closing would lose the log or leave it for recovery as "unfinished" (REQ-REC-15). |
| D-B4 | Dialog wording. | Title and question: "Do you want to shut down?". Message: "A log that is running is saved first." Buttons: **Cancel** (default, focused) and **Shutdown**. |

Still open: none.

Note: the dialog's Cancel is separate from the recording Cancel (REQ-REC-12). The requirements and the UI text must keep that distinction.

---

## 6. Out of scope

- The PWA browser back button (D-B1).
- The Android Home and Recents buttons. They are not part of this request and keep their system behaviour.
- Closing the app while a log is running without saving it. Shutdown always saves first.
- Changes to recording, cleaning, statistics, export or the notification.
- Native Java or plugin changes. Not expected.

---

## 7. Implementation log

Each entry records what was done in a phase, what was tested, and any deviation from the plan.

### B0: decisions. Done 2027-01-01

- D-B1 to D-B4 confirmed as recommended (§5). No code changed. `Requirements.md` not changed.
- D-B2 (a) extended REQ-NAV-37 (back closes an open dialog first), replaced `cancel-shutdown` in `backAction` with the general `close-dialog`, and added the dialog stack (§3.6) to Phase B1.

Baseline before B1: 41 test files, 536 tests passing; type check clean.

### B1: back to Home, dialog stack. Done 2027-01-01

- `src/platform/index.ts`: `onBackButton(handler)` and `exitApp()`. Both do nothing in the browser (D-B1). The native side uses `@capacitor/app` through a dynamic import, as `onAppResume` does.
- `src/app/backButton.ts`: the `Screen` type (moved from `App.tsx`, which re-exports it), `backAction(screen, dialogOpen)` and `handleBack(screen, handlers)`. `handleBack` is an addition to the plan: it carries out the action, so the dispatch is unit-tested as well as the rule.
- `src/ui/dialogStack.ts`: `pushDialog`, `topDialog`, `resetDialogStack`. Placed in `src/ui/` rather than `src/app/`, because only UI components register on it.
- `ConfirmDialog` registers itself while mounted, through a ref to the latest `onDismiss`. `MainScreen` and `LogListScreen` are unchanged.
- `App.tsx`: the listener is registered once, reads the screen from a ref, and removes itself safely even if the component unmounts before registration finishes. If the handler throws, it logs the error and goes Home, so back never does nothing.

### B2: Shutdown question. Done 2027-01-01

- `ConfirmDialog` gained `dismissLabel` (default "Keep") and `busy` (disables both buttons).
- The dismiss button now receives focus when any dialog opens, so the safe choice is the default. This also applies to Discard ride and Delete log, where Keep is the safe choice. A small change beyond the plan, noted here so it can be reverted if unwanted.
- `App.tsx` renders the dialog on Home with the wording from D-B4. Cancel, a tap outside and back all call `cancelShutdown`.

### B3: Shutdown. Done 2027-01-01

- `src/app/shutdown.ts`: `shutDown({ isLogOpen, stop, exit })`. It saves the log with `recorder.stop()` and closes only after the save succeeds. On failure it returns the error and does not close (D-B3).
- `App.tsx` reads the recorder state from `recorder.snapshot()` when Shutdown is pressed. A ref (`shuttingRef`) blocks a second tap that arrives before the buttons are re-rendered as disabled. While saving, Cancel, a tap outside and back do nothing.
- On failure the dialog closes, the error is shown in the notice line on Home, and the log list is refreshed. A failure of `exitApp` itself is reported the same way, after the log is saved, so the dialog cannot stay stuck in its saving state.

### B4: documentation. Done 2027-01-01

- `Requirements.md` §4.0: intro amended; REQ-NAV-22 and REQ-NAV-33 amended; REQ-NAV-37 to REQ-NAV-40 added, with the text of §2.1 of this file. The draft number is unchanged, as for the Home screen change.

### B5: verification. Partly done 2027-01-01

Done:
- `npx tsc --noEmit -p .`: clean.
- `npx vitest run`: 45 files, 568 tests passing (baseline 536). New: `backButton.test.ts` (every row of the §3.2 table, plus the dispatch and the close-then-Home sequence), `dialogStack.test.ts`, `shutdown.test.ts` (order of save and close, no log open, failed save, failed close after a successful save, and with the real recorder: recording, paused and performance logs end as **finished**), `platform/index.test.ts` (the browser registers no listener, and exit does nothing), and three `ConfirmDialog` tests in `components.test.tsx`.
- `npx vite build` (output to a temp folder): succeeds.

Deviation from the plan's test list: the planned `App.test.tsx` interaction tests (pressing back on each screen, pressing Shutdown) were not written. The project has no DOM test environment; `App.test.tsx` renders to a string, where effects and clicks do not run. The same behaviour is covered by the pure-function tests above (`handleBack`, `shutDown`, the dialog stack). Adding a DOM environment (for example `happy-dom`) would be a new dependency and was left out.

Not done, and why:
- The APK is not built or tested. The back button exists only on an Android device. `npx cap sync android` (after `npm run build`), an APK build and the device checks in §4.1 are still needed.

Open items from this phase:
- Device checks 1 to 7 in §4.1, including check 7 (what back did before this change).
- After Shutdown with a log running, confirm that the persistent notification is gone and that the log shows as finished on the next start (check 3).
