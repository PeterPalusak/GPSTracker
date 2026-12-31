# Home screen and two-screen navigation: requirements update and implementation plan

Status: **implementation in progress, 2026-12-31.** All decisions D-H1 to D-H6 are confirmed (§5). Phases H0 and H1 are done; see the implementation log in §7.

Scope: restructure the navigation so the app opens on a Home screen with four buttons (GPS Tracker, Performance, Logs, Settings). Every other screen gets a Home icon. GPS Tracker and Performance start tracking when they are entered. While one of them has a log open, the other is disabled on the Home screen, so only the active one can be opened and the two logs never run at the same time.

Requirement IDs continue from the existing sequence (REQ-NAV-21 onward), so no existing ID changes meaning. The text of the requirements below goes into `Requirements.md` and `Accelleration_Requirements.MD` once the decisions are confirmed (Phase H6).

---

## 1. Current state (from the code, 2026-12-31)

| Item | Where | Today |
|---|---|---|
| Screen type | `src/ui/App.tsx` | `'main' \| 'performance' \| 'logs' \| 'settings'`, starts at `main` |
| Header | `App.tsx` | `<h1>` returns to `main`; `<nav>` holds Performance, Logs, Settings buttons. No button for GPS Tracker. |
| GPS Tracker | `MainScreen.tsx` | Mounted only when active. Start button calls `recorder.start()` (line ~58). |
| Performance | `PerformanceScreen.tsx` | Always mounted, hidden with `<div hidden>` so readiness, wake lock and wanted-speed alert keep running. Start calls `recorder.start({ type: 'performance', vehicle })` (line ~91). |
| Logs | `LogListScreen.tsx` | Lists all logs, route and performance. Export buttons are hidden for performance logs. |
| Settings | `SettingsScreen.tsx` | Mounted only when active. |

Gaps against the request: there is no home screen, the GPS Tracker has no nav entry, nothing starts automatically, and the header nav is the only way between screens.

---

## 2. Requirements update

### 2.1 New requirements: Home screen and navigation

Add as a new subsection **§4.0 Home screen** in `Requirements.md`, before §4.1.

| ID | Requirement |
|---|---|
| REQ-NAV-21 | The app shall open on a **Home** screen. It shall show four buttons: **GPS Tracker**, **Performance**, **Logs** and **Settings**. Nothing else is required on the Home screen. |
| REQ-NAV-22 | Every screen other than Home shall have a **Home** icon in its header that returns to the Home screen. It is the only way to move between screens. Pressing it shall not stop, pause or resume a log. |
| REQ-NAV-23 | The **GPS Tracker** button shall open the GPS Tracker screen (the screen defined in §3 and §5). If no route log is open, it shall also start a route log at once, as the Start control does (REQ-REC-1). If a route log is already open (running or paused), it shall only open the screen and leave the log unchanged (REQ-NAV-27). Subject to REQ-NAV-28, REQ-NAV-29 and REQ-NAV-32. |
| REQ-NAV-24 | The **Performance** button shall open the Performance screen. If no performance log is open, it shall also start a performance log at once, as the Start control does (REQ-ACC-10). If a performance log is already open (running or paused), it shall only open the screen and leave the log unchanged (REQ-NAV-27). Subject to REQ-NAV-28, REQ-NAV-29 and REQ-NAV-32. |
| REQ-NAV-25 | The **Logs** button shall open the list of logs. The list shall include both route logs and performance logs (REQ-NAV-2, REQ-ACC-107). |
| REQ-NAV-26 | The **Settings** button shall open the Settings screen (REQ-NAV-7). |
| REQ-NAV-27 | Entering a tracking screen from another screen shall act on that screen's log as follows: (a) if no log of that screen's type is open, a new log starts; (b) if a log of that type is open and running, the log continues unchanged; (c) if it is open and paused, the log stays paused and is not resumed. Auto-start shall not run on app open, on re-render, or when the screen is already showing. After the user presses Stop, the screen does not start a new log until the user leaves and re-enters it. Re-entering after Stop therefore starts a new log (rule a). |
| REQ-NAV-28 | At most one recording shall be active at a time. If a recording is already active, entering a tracking screen shall not start a second one. The screen shall show a notice that names the active recording and says where it can be stopped. This is a safety check: the Home screen (REQ-NAV-32) already prevents the case from the UI. |
| REQ-NAV-29 | A tracking screen shall show **Permit Location** (REQ-PERM-1) while location is not granted, unless a log is open. A log shall start only when location is granted. |
| REQ-NAV-30 | Leaving a tracking screen shall not stop, pause or resume its log, whether the log is running or paused. Recording continues under §10. When the user returns to the screen, it shall show the current state of the log (running or paused), not the initial state. |
| REQ-NAV-31 | The Performance screen shall stay mounted while hidden, so that readiness, the wake lock and the wanted-speed alert keep running during a run (existing behaviour, kept). |
| REQ-NAV-32 | While a route or performance log is open (recording or paused), the Home screen shall disable the button of the other tracker: if a GPS route log is open, **Performance** is disabled, and if a performance log is open, **GPS Tracker** is disabled. The button of the open log stays enabled and opens its screen without starting a new log. The disabled button shall show the reason in its text: **Performance (stop GPS Tracker first)** when a route log is open, and **GPS Tracker (stop Performance first)** when a performance log is open. When the open log is closed (stopped, cancelled, or closed by recovery), both buttons are enabled again. **Logs** and **Settings** stay enabled while a log is open. |
| REQ-NAV-33 | The Home screen shall show the title "GPS Logger", which is not a control. Each other screen shall show its own name as its title: **GPS Tracker**, **Performance**, **Logs** or **Settings**. Only the Home icon returns to the Home screen (REQ-NAV-22). |
| REQ-NAV-34 | On the Home screen, the button of an open log shall end with its state: **GPS Tracker (started)** or **GPS Tracker (paused)**, and likewise **Performance (started)** or **Performance (paused)**. "Started" means running. |
| REQ-NAV-35 | Exported files of a route log shall have `_tracker` added to the file name, before the extension. Exported files of a performance log shall have `_performance` added. This applies to every export format (GPX, KML, CSV). The stored log name is unchanged. |
| REQ-NAV-36 | Location permission shall be checked when the app starts and kept up to date while it runs. While location is not granted, the Home screen shall show that location is needed, offer **Permit Location**, and disable its four buttons. When location is granted the buttons are enabled. This applies whether or not a log is open. |

### 2.2 Amendments to existing requirements

| ID | Current wording (summary) | Amended wording |
|---|---|---|
| REQ-REC-0 | On app open the combined button shows **Start**, not highlighted. | On app open the app shows the Home screen (REQ-NAV-21) and no recording is started. The Start/Stop, Pause and Cancel states of §3.0 apply on the GPS Tracker screen whenever a recording is not running, including after an auto-start that could not begin (REQ-NAV-28, REQ-NAV-29). |
| REQ-NAV-1 | A **List of logs** button shall open a separate screen. | The **Logs** button on the Home screen shall open the list of logs (REQ-NAV-25). |
| REQ-NAV-7 | A **Settings** button shall open a separate screen. | The **Settings** button on the Home screen shall open the Settings screen (REQ-NAV-26). |
| REQ-ACC-1 | The Performance screen is reached from the top navigation alongside **Logs** and **Settings**. | The Performance screen is reached from the **Performance** button on the Home screen (REQ-NAV-24). The top navigation bar is removed. |
| REQ-ACC-10 | The Performance screen shall have a **Start** control that starts logging at once. | Unchanged, plus: entering the Performance screen starts a performance log in the same way (REQ-NAV-24). |
| §3 intro | "The main screen shall provide three recording controls". | "The GPS Tracker screen shall provide…". The screen is renamed in the UI and in the requirements. Behaviour is unchanged. |
| REQ-STAT-1, §10 | "main screen" | "GPS Tracker screen". Wording only. |
| REQ-NAV-6 | Export uses the format set in Settings. | Unchanged, plus the file-name suffix in REQ-NAV-35. |

### 2.3 Existing inconsistency to resolve (not caused by this change)

REQ-ACC-107 says performance logs shall be exported like any other log. The current `LogListScreen` hides the export buttons for performance logs. Resolved by D-H6: performance logs export like any log, with the file-name suffix (REQ-NAV-35). The hiding is removed in Phase H4. Confirm the current behaviour in the UI before H4 starts.

---

## 3. Design

### 3.1 Navigation model

- `App.tsx`: `type Screen = 'home' | 'gps' | 'performance' | 'logs' | 'settings'`, starting at `'home'`.
- Remove the `<nav>` from the header. Each non-home screen gets a **Home** icon in its header, next to its own name as title (REQ-NAV-33). The title is not a control (D-H1). The Home screen shows the "GPS Logger" title, which is also not a control.
- A new `HomeScreen` component (`src/ui/screens/HomeScreen.tsx`) holds the four buttons. It takes callbacks, plus the state of the open log (none, route, or performance), the status line text (D-H4), and the button labels with the (started) or (paused) suffix (REQ-NAV-34).
- Button availability is a pure function of the open-log type, for example `trackerAvailability(openType)` in `src/app/entryStart.ts`, returning `{ gps: enabled, performance: enabled, gpsReason?, performanceReason? }`. It is unit-tested, and `HomeScreen` only renders its result (REQ-NAV-32).
- Keep the Performance mount-but-hide pattern (REQ-NAV-31). Use `hidden={screen !== 'performance'}` as today.

### 3.2 Auto-start on entry

- Do the auto-start from an **effect that watches the screen value**, not from mount. Mounting alone is not enough because Performance is always mounted, and it must start only on the transition from another screen to Performance.
- Pattern: keep `prevScreen` (a ref). When `screen` changes to `gps` or `performance`, run the entry check for that screen's log type:
  1. If a log of this type is open (running or paused) → do nothing to the log. Only show the screen with its current state (REQ-NAV-27 b and c, REQ-NAV-30).
  2. If a log of the other type is open → do not start; show the notice (REQ-NAV-28). The Home screen disables this case (REQ-NAV-32), so this path is a safety check only.
  3. If permission is not granted → nothing starts. Home keeps the tracker buttons disabled (REQ-NAV-36), so this is reached only if permission is lost while on the screen (REQ-NAV-29).
  4. Otherwise (no log open, e.g. after Stop) → call `recorder.start()` (route) or `recorder.start({ type: 'performance', vehicle })` (performance). This is REQ-NAV-27 rule (a).
- Helper table (for unit tests):

  | Screen entered | Open log on entry | Result |
  |---|---|---|
  | GPS Tracker | none | new route log starts |
  | GPS Tracker | route, running | unchanged, still running |
  | GPS Tracker | route, paused | unchanged, still paused |
  | GPS Tracker | performance (any state) | no start; notice; GPS button disabled on Home |
  | Performance | none | new performance log starts |
  | Performance | performance, running or paused | unchanged |
  | Performance | route (any state) | no start; notice; Performance button disabled on Home |
- Put this logic in one helper (for example `src/app/entryStart.ts`) with unit tests. The screen components only call it.
- Check: the Recorder is created in `main.tsx` and survives screen changes. Confirm that the wake lock (REQ-BG-1) and the recorder subscriptions are not tied to `MainScreen` mount. If they are, move them up (a Phase H2 task).

### 3.3 Returning to a running recording

- `MainScreen` (GPS Tracker) and `PerformanceScreen` must read the current recorder state on mount, not assume "Idle" (REQ-NAV-30). The statistics panel must read the stored stats for the active log, as on reopen (REQ-BG-12).
- Performance results: a new run starts on entry, so the last run's results leave the Performance screen. They stay in the Logs list. See D-H5.

### 3.4 Logs screen

- Show a type label on each row: **GPS** or **Performance** (REQ-NAV-25). Without it, the user cannot tell the two kinds apart in one list.
- Export: as for any log (REQ-ACC-107). Remove the hiding of export buttons for performance logs. File names get the suffix from REQ-NAV-35 (`_tracker` or `_performance`). The stored log name is unchanged.

### 3.5 Settings screen

- Settings already is a full screen. It only needs the Home button and removal of the nav bar.

---

## 4. Implementation phases

Each phase ends with `npx vitest run`, `npx tsc --noEmit -p .` and `npx vite build` (output outside the repo, as before). The plan file is updated after each phase, as agreed for the statistics work.

| Phase | Work | Tests and checks | Depends on |
|---|---|---|---|
| **H0** | Confirm D-H1 to D-H6 (§5). | Done 2026-12-31 | User |
| **H1** | Navigation model: `Screen` type, `HomeScreen`, Home icon on the other screens, remove the header nav, titles (REQ-NAV-33), button labels with (started)/(paused) (REQ-NAV-34). Home buttons disabled from the open-log type (REQ-NAV-32) via `trackerAvailability`. | `App.test.tsx`: opens on Home; each Home button opens its screen; Home icon returns; Home title and other titles are not controls; labels show (started) or (paused). Unit tests for `trackerAvailability`: none open → both enabled; route open → performance disabled, GPS enabled; performance open → GPS disabled; paused counts as open; closed → both enabled. Update existing tests that query the old nav buttons. | H0 |
| **H2** | GPS Tracker entry: auto-start helper, permission and conflict handling, state read on entry. Verify wake lock and recorder subscriptions are not tied to `MainScreen` mount. | Unit tests for the helper, covering every row of the table in §3.2: no log → starts; running route → unchanged; paused route → stays paused; performance open → no start. Also: no start on re-render, permission-missing path, Stop then stay stopped, Stop then re-enter → new log. `recorder.test.ts` if the recorder API changes (it should not). | H1 |
| **H3** | Performance entry: entry effect on the `screen` transition, same helper, hidden mount kept, state read on entry. | Tests: no log → starts a performance log; hidden mount does not start it at app open; leaving during a run does not stop it (REQ-NAV-30, REQ-NAV-31); running and paused performance log → unchanged on re-entry. | H2 |
| **H4** | Logs list: type label per row; export for performance logs (remove the hiding); file-name suffix `_tracker` / `_performance` (REQ-NAV-35). Home icon. | `LogListScreen.test.tsx`: both types listed; label shown; performance export buttons visible. Export tests: file names carry the right suffix for GPX, KML and CSV; stored log names unchanged. | H1 |
| **H5** | Settings: Home icon, remove nav. Status line on Home (D-H4). | `SettingsScreen` and Home tests. | H1 |
| **H6** | Documentation: amend `Requirements.md` (§3 intro, REQ-REC-0, REQ-NAV-1, REQ-NAV-6, REQ-NAV-7, new §4.0 REQ-NAV-21 to 35, §10 wording), amend `Accelleration_Requirements.MD` (REQ-ACC-1, REQ-ACC-10; REQ-ACC-107 wording unchanged). Add a "Home screen" entry to the plan's status table. | Read-through for consistent IDs. | H1 to H5 |
| **H7** | Verification: full test run, type check, build. Manual check in the browser (PWA) of all four paths, plus a recording left running while navigating. APK: `npx cap sync` and a device check is needed; it cannot be done here. | Results reported with counts. | H1 to H6 |

Estimated size: H1 and H2 are the largest. H3 to H5 are small.

Risk notes:
- **Auto-start can create unwanted logs** if the user enters a tracking screen after Stop by mistake. Stop is one tap, and the log is kept with its statistics, so the cost is a short unwanted log that can be deleted (REQ-NAV-8). Entering a screen while its log is running or paused never creates a log, so the risk is limited to re-entry after Stop. Accepted, as asked.
- **Wake lock and recorder state are the main hidden risk.** If either is tied to a screen mount, leaving GPS Tracker during a recording would break REQ-BG-1 or REQ-NAV-30. H2 checks this first.
- **Stale disabled state after a crash.** If the app closes during a recording, recovery closes the log (REQ-REC-16) and the Home screen must recompute availability from the recovered state, otherwise both buttons stay disabled. Cover this in H1 tests.
- **Existing tests** that query the top navigation buttons (`App.test.tsx`, and possibly `components.test.tsx`) will need updating in H1.

---

## 5. Decisions (confirmed 2026-12-31)

| ID | Question | Decision (2026-12-31) |
|---|---|---|
| D-H1 | Can the title "GPS Logger" be tapped to go Home? | **No.** The title on Home is not a control. Other screens show their own name as title. Only the Home icon navigates (REQ-NAV-33). |
| D-H2 | Do screens move between each other directly, or only through Home? | **Only through Home** (REQ-NAV-22). |
| D-H3 | When a log is open and the other tracker is entered | Resolved earlier: the other tracker button is disabled on Home (REQ-NAV-32). The notice in REQ-NAV-28 stays as a safety check only. |
| D-H4 | Home screen shows a status line when a log is open? | **Yes.** Button labels end with "(started)" or "(paused)" (REQ-NAV-34). |
| D-H5 | On entering Performance, the previous run's results | **(a)**: the screen leaves them; they are found in Logs. |
| D-H6 | Performance logs in the Logs list: export? | **Export like any log**, with the file-name suffix `_tracker` (route) or `_performance` (performance) (REQ-NAV-35). The stored log name is unchanged. |

Confirmed:
- While a log of a screen's type is running or paused, entering that screen does nothing to the log (REQ-NAV-27 b and c). Entering it when no log is open, for example after Stop, starts a new log (REQ-NAV-27 a).
- Auto-start applies on every entry with no log open (REQ-NAV-27 a).
- A paused log counts as open (REQ-NAV-32).

Still open: none.

---

## 6. Out of scope

- Phase 7 and Phase 8 of `GPS_statistics_improvement_plan.md` (field validation, return rule). Not affected.
- Changes to recording logic, cleaning, statistics or export formats. This change is navigation and entry behaviour only.
- Native APK plugin changes. Not needed for this change.

---

## 7. Implementation log

Each entry records what was done in a phase, what was tested, and any deviation from the plan.

### H0: decisions. Done 2026-12-31

- D-H1 to D-H6 confirmed (§5). No code.

### H1: navigation model. Done 2026-12-31

Implemented:
- `src/app/entryStart.ts` (new, pure): `TrackerKind`, `OpenLog`, `openLogFrom`, `sameOpenLog`, `trackerAvailability` (button labels and enabled state, REQ-NAV-32, REQ-NAV-34), `homeStatus` (D-H4), `entryAction` (REQ-NAV-27 to REQ-NAV-29, used from H2).
- `src/app/useOpenLog.ts` (new): the open log from the recorder. It re-renders only when the open log's kind or paused state changes, not on every fix.
- `src/ui/components/AppHeader.tsx` (new): the title, and the Home icon on every screen except Home (REQ-NAV-22, REQ-NAV-33). The title is text, not a control (D-H1).
- `src/ui/screens/HomeScreen.tsx` (new): four buttons, the status line, and the disabled and "(started)/(paused)" labels.
- `src/ui/App.tsx`: `Screen` is now `home | gps | performance | logs | settings`, and the app opens on Home. The top nav bar is removed. `initialScreen` prop, for tests only. Tracker buttons only open their screen for now (entry start comes in H2).
- `src/ui/styles.css`: the nav styles are replaced with header, Home icon and Home button styles.

Tests:
- `src/app/entryStart.test.ts` (new, 17 tests): availability for each open state, status text, entry action table.
- `src/ui/App.test.tsx`: Home shows the four destinations and no nav bar; the Home screen has no Home icon; every other screen has a Home icon and its own title.
- Result: `tsc` clean. `vitest`: 41 files, 526 tests passing (baseline 508).

Deviations:
- The Home status line shows the state only ("Recording: GPS Tracker" / "Paused: GPS Tracker"), with no elapsed time. A timer would re-render the shell every second. A timer can be added later inside `HomeScreen` if wanted.
- The Home buttons' container is labelled "Main menu", not "Home", so it does not clash with the Home icon's label.
- H5 (Settings Home icon, nav removal) was done in H1, because the header is shared by all screens.

### H2: GPS Tracker entry. Done 2026-12-31

Implemented:
- Entering the GPS Tracker from Home follows `entryAction` (`src/app/entryStart.ts`): open log of the same kind → left alone; no log → a new route log starts; location refused → the screen shows Permit Location and the log starts once permission is granted in that visit; other kind open → not started, a notice is shown (REQ-NAV-27 to REQ-NAV-29).
- The start runs from the tap, not from a mount or re-render. The Home icon clears any start that was waiting for permission.
- Wake lock moved from `MainScreen` and `PerformanceScreen` to `App`: `useWakeLock(openLog !== null)`, passed to both screens as a `wakeLock` prop. Leaving the GPS Tracker during a recording no longer releases it (REQ-BG-1, REQ-NAV-30). Reading the code, the lock was released on unmount, so this was a real risk, not only a theoretical one. It has not been tested in a browser.
- `useOpenLog` (H1) drives the open-log state; `App` keeps a `notice` line for refused starts.

Tests: `entryStart.test.ts` covers every row of the entry table (open, start, wait-for-permission, blocked). `MainScreen` and `PerformanceScreen` test props gained `wakeLock`.

Deviation: the click wiring in `App` has no unit test. The project has no DOM test library, and adding one is a dependency decision. The wiring is covered by the type check and by the browser check in H7.

### H3: Performance entry. Done 2026-12-31

Implemented:
- Entering Performance from Home uses the same `entryAction`. A new start also calls `unlockAlarm()` inside the tap, as the Start button already does.
- Performance stays mounted and hidden (REQ-NAV-31). Nothing starts on mount, so app open starts nothing.
- D-H5 (option a): each visit to Performance starts with no results shown. `App` counts visits (`performanceVisit`), and `PerformanceScreen` shows a result only when it was chosen in the current visit (by Stop, or from the log list on that screen). The earlier results stay in the list and in Logs. The list's select shows "Choose a log" when nothing is selected.
- A running or paused performance log is left alone on re-entry (REQ-NAV-27 b, c).

Tests: the entry rules are in `entryStart.test.ts`. The visit rule has no unit test. `PerformanceScreen` renders without effects, so the visit state can only be checked in the browser (H7).

### H4: Logs list. Done 2026-12-31

Implemented:
- Each row is labelled **GPS** or **Performance** (`LogList.tsx`). Before, only performance rows had a label.
- Performance logs get the same export buttons as route logs (D-H6). `LogListScreen` no longer hides them.
- File names carry the suffix (REQ-NAV-35): `exportBaseName(log)` in `src/core/export/index.ts` gives `<name>_tracker` or `<name>_performance`. It is used by GPX, KML and CSV.
- Interpretation: the performance PNG charts (`eventFileName`, PerformancePanel) also get `_performance`, so every file from a performance log can be told apart. REQ-NAV-35 has been amended to include PNG. Tell me if you wanted GPX, KML and CSV only.
- The stored log name is unchanged.

Tests: `export.test.ts` (suffix for route, performance, untyped logs; stored name unchanged), `exportFlow.test.ts` and `useCsvExport.test.ts` (updated to `_tracker`), and `LogListScreen.test.tsx` (row labels).

### H5: Settings. Done in H1

The Settings screen gets the Home icon from the shared `AppHeader`, and the nav bar is gone. The Home status line was also done in H1. Nothing else changed on Settings.

### H6: Documentation. Done 2026-12-31

- `Requirements.md`: §3 intro uses "GPS Tracker screen"; REQ-REC-0 and the §3.6 idle row are amended; new §4.0 with REQ-NAV-21 to REQ-NAV-35; REQ-NAV-1, REQ-NAV-6, REQ-NAV-7 and REQ-STAT-1 amended for the new screens and the file-name suffix.
- `Accelleration_Requirements.MD`: REQ-ACC-1 (reached from Home), REQ-ACC-10 (entry starts a log), REQ-ACC-107 (file-name suffix).
- The historical decision table in `Accelleration_Requirements.MD` (the row mentioning "the main screen") is left as it was, because it records an earlier decision.

### H7: verification. Partly done 2026-12-31

Done:
- `npx tsc --noEmit -p .`: clean.
- `npx vitest run`: 41 files, 530 tests passing (baseline 508 before this work).
- `npx vite build` (output to the temp folder, as before): succeeds.

Not done, and why:
- The browser pass could not run. The machine's policy blocks DevTools remote debugging and headless browsers ("disallowed by the system admin"). The check script is in a temp folder outside the repo, and it was not run. I did not try to get around the policy.
- The APK is not built or tested. `npx cap sync` and a device check are still needed (see §6).

Manual check to run in a browser (about 5 minutes):
1. The app opens on Home with four buttons: GPS Tracker, Performance, Logs, Settings. No Home icon, and the title does not respond to taps.
2. Tap GPS Tracker. It opens with the title "GPS Tracker", and recording starts at once (Stop is shown).
3. Tap the Home icon. The status line reads "Recording: GPS Tracker". The GPS button reads "GPS Tracker (started)". Performance is disabled and reads "Performance (stop GPS Tracker first)".
4. Tap "GPS Tracker (started)". The log is still running. Pause, go Home, and tap "GPS Tracker (paused)". It is still paused (Re-Start shows).
5. Stop, go Home. Both buttons are plain and enabled. Tap Performance. It starts a performance log at once. GPS Tracker is disabled while it runs.
6. Stop the performance log. Go Home, tap Performance again. No results show on the new visit (D-H5). They are in Logs.
7. Logs: each row is labelled GPS or Performance. Performance logs have the same export buttons. Exported file names end in `_tracker` or `_performance`.
8. Settings: the title is "Settings", and the Home icon returns to Home.
9. With the screen locked or another app in front during a route recording, the recording continues (unchanged from before).

Open items from this phase:
- The browser check above.
- The APK: `npx cap sync`, then a device check of the same flows. The background plugin still does not expose satellites or provider (unchanged from the statistics plan).
- The exact text of the notice in REQ-NAV-28 ("… is running. Stop it on its screen first.") is a wording choice; it is only reachable if the Home guard is bypassed.
- Permission states other than `granted` (`prompt`, `unknown`, `denied`): resolved in H8. Home stays locked until permission is granted.

### H8: permission gate on Home. Done 2026-12-31 (user request)

Request: at app start, check location permission. If it is not granted, disable all buttons and ask the user to grant it. The other decisions stand.

Implemented:
- Startup check: unchanged. `App` queries the permission at start, watches it, and re-checks on app resume. Until the first answer the state is `unknown`, so Home stays locked.
- `homeLocked(permission)` (`src/app/entryStart.ts`): true whenever permission is not `granted`, whether or not a log is open (REQ-NAV-36). `navigationEnabled` disables Logs and Settings when Home is locked. `trackerAvailability(open, permission)` disables both tracker buttons when Home is locked.
- Home screen: while permission is not granted it shows the existing `PermissionGate` ("Location needed", with **Permit Location**, or the Settings route in the APK). All four buttons are disabled.
- Entry: `entryAction` returns `wait-for-permission` for any state other than `granted`. The pending-start mechanism from H2 is removed, because a tracker can no longer be entered without permission.
- Tracking screens: `MainScreen` and `PerformanceScreen` now show the gate for any state other than `granted` while no log is open (REQ-PERM-1), not only for `denied`.

Interpretations (please confirm):
- "All buttons" is read as the four Home buttons. The **Permit Location** button stays enabled, since it is how permission is granted.
- Permission withdrawn while a log is open: no exception. Home locks all four buttons, the same as in any other state (you said this case is exceptional, so it is not handled specially). The recording can then be stopped from its own screen only, or after permission is granted again. The tracking screen keeps its controls and the existing 'permission withdrawn' notice.

Requirements: REQ-NAV-29 amended; REQ-NAV-36 added in `Requirements.md` and in §2.1 of this plan.

Tests: `entryStart.test.ts` covers `homeLocked`, the locked and unlocked button states, the rule that the open log is disabled too when permission is withdrawn, and the `wait-for-permission` rule. `App.test.tsx` checks that the gate shows and all four buttons are disabled at app start. `App.test.tsx` also checks that a `prompt` state shows the gate on a tracking screen.

Result: `tsc` clean. `vitest`: 41 files, 537 tests passing.

Not verified in a browser, for the same reason as in H7. Manual check: on first start with permission not granted, the Home buttons are disabled and Permit Location is shown. Granting it enables the buttons without a reload.
