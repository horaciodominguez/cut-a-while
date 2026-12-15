# Changelog

All notable changes to this project will be documented in this file.

## [0.1.9] - 2026-12-15

### Added

- Seasonal theme (Dec 15 – Jan 6, local time): soft gold wash, holly break tint, idle note — toggle with `cut-a-while.seasonalTheme` (default on)

## [0.1.8] - 2026-10-23

### Fixed

- Starting with an empty task input clears the previous task instead of reusing it
- Auto-pause only pauses focus; breaks keep running when the window loses focus
- Completion sound plays even if the timer panel was never opened this session
- Long restore gaps no longer credit a fake pomodoro or auto-start focus
- Break-done toast shows “focus started” when auto-start is on
- Stats week chart bars use real heights; Total merges count and minutes
- Project focus time accrues only when a work cycle completes (Stop no longer inflates folder totals)

### Changed

- Task edits persist on blur while idle; chips toggle selection and match Tasks order
- Break controls drop Stop (Pause + Start next focus); break Stop skips the discard modal
- Paused break shows “Paused”; Reset Cycle clarifies counter and task reset
- Settings sliders are full-width; break steps are coarser; Sound themes hide when sound is off
- Status bar tooltip is stable, shows Today, and links to the panel
- Timer ticks no longer write globalState every second; `stopped` merges into `idle`
- Removed unused streak helpers and dead storage APIs; settings descriptions match real behavior

## [0.1.7] - 2026-10-16

### Changed

- Status bar click starts or pauses the timer (open the panel from the Command Palette or Activity Bar)
- Stop resets the clock to the next focus length instead of leaving a mid-break remnant
- A paused break keeps Resume, Stop, and Start next focus
- Completion toast only appears when the timer panel is hidden
- Dismissing the auto-pause Resume prompt leaves the timer paused without asking again
- Activity Bar overview is Open + Today (no streak). Status bar alignment lives in the Settings drawer
- Removed unused file-focus hover tracking and the unused streak field from the panel protocol

### Fixed

- Drawers focus the first content control, not Close
- Status bar uses theme colors only (no hard-coded state colors)
- `setTask` emits a state update so the host and panel stay aligned

## [0.1.6] - 2026-10-13

### Changed

- Changing Work while idle or stopped updates the clock. Duration sliders save when you release them, and apply to the next session
- **Show Statistics** opens the stats drawer even if the panel was just created
- Stats “Week” matches the last-7-days chart. Today shows its minutes, and the total is labeled all-time
- Auto-start, Auto-pause, the long-break interval, and Zen mode have a one-line hint. The whole toggle row is clickable
- Sound preview plays the focus-end sound. Task chips show the most recent tasks
- Header icons close the open drawer. Button text stays readable on light accents, and the green accent is no longer the break color

### Fixed

- The stats and tasks drawers no longer flash an empty state before data arrives
- Add stays disabled when the task text is empty, and delete stays visible

## [0.1.5] - 2026-10-06

### Changed

- Start / Pause pauses a break and resumes a paused session. Skipping a break stays on the panel button **Start next focus**
- A break shows Pause, Stop, and Start next focus. The phase says **Long break** when that break is the long one
- The task name stays through the break and the next focus. Start no longer creates a task by itself
- The footer and the Activity Bar count pomodoros finished today. The dots show only this cycle
- Finishing a cycle shows one short notice. Start, Pause, and Reset no longer add a toast
- If you dismiss the auto-pause Resume prompt, the next time the window focuses asks again
- The status bar no longer blinks. The highlighted background is only while focus is running
- The Activity Bar lists Open, today, and streak. It no longer repeats the clock
- Removed the default `Ctrl+Shift+T` / `Cmd+Shift+T` shortcut so it no longer overrides Reopen Closed Editor

### Fixed

- Stop and Reset confirmations describe what they actually do. Reset is available whenever this cycle has pomodoros, including while idle
- Reopening the timer panel no longer flashes a fake 25:00 before the real state arrives
- In a short panel, the timer scrolls and the arc shrinks so Start and the task stay reachable

## [0.1.4] - 2026-09-28

### Added

- Activity Bar overview with **Open Timer Panel** and Start / Pause (the sidebar is no longer the timer itself)
- Task chips select a task; **Start** begins the session, and the task stays editable while focusing
- Mac shortcut `Cmd+Shift+T` for Start / Pause
- Keyboard-visible task delete, `aria-pressed` on panel drawers, and a live region when the phase changes

### Fixed

- Focus tracker, tree, and timer panel release their listeners when the extension disposes
- Windows completion beeps time out and no longer stack on top of each other

## [0.1.3] - 2026-09-22

### Fixed

- Zen Mode exits safely on pause/break/stop (no blind toggle that re-enters Zen)
- Settings drawer scroll jump when settings sync from VS Code
- Nested / always-visible scrollbars in the Settings drawer
- Stop mid-session works via host confirmation (`window.confirm` is blocked in webviews)
- Reset confirmation aligned between panel and Command Palette
- Sound theme preview on Windows matches completion (system beeps per theme)

### Added

- Escape, focus trap, `aria-modal`, and reduced-motion support for drawers
- Bidirectional settings sync (VS Code Settings ↔ panel) with aligned slider ranges
- Session dots follow `longBreakInterval`
- Confirmation dialogs for destructive Stop and Reset

## [0.1.2] - 2026-09-14

### Fixed

- Streak calculation across month and year boundaries (e.g. Feb→Mar, Dec→Jan)
- Race when resetting/stopping during cycle completion
- Expired cycles while VS Code was closed are now recorded as completed sessions
- Auto-pause now pauses breaks correctly and resumes to the right phase
- Concurrent storage writes no longer overwrite each other
- Timer countdown stays accurate when the extension host delays ticks (wall-clock)

### Added

- `cut-a-while.autoPause` setting (and in-panel toggle) to disable pause-on-blur

## [0.1.1] - 2026-08-28

### Fixed

- Completion sounds now play while coding (not only when the timer panel has focus)
- Windows uses a reliable system beep on cycle completion
- Sound theme preview respects the Enabled toggle
- Marketplace category set to `Other` only (invalid `Productivity` removed)

## [0.1.0] - 2026-08-28

### Added

- Pomodoro timer with work, short break, and long break cycles
- Status bar countdown and activity bar tree view
- Timer panel webview with progress arc, session dots, and streak
- Task chips, todo drawer, and session statistics
- Six completion sound themes and six accent colors
- Optional Zen Mode on focus start
- Auto-pause when VS Code loses focus
- File and project focus time tracking
