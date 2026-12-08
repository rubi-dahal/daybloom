# DayBloom

Local-first daily routine web app. Spec: `design.md`.

## Commands
- `npm install`
- `npm run dev`: dev server
- `npm test`: Vitest, run once (jsdom, fake-indexeddb, TZ=Asia/Kathmandu)
- `npm run lint`: oxlint
- `npm run build`: `tsc -b` plus the Vite build (also writes `dist/404.html`)
- `BASE_PATH=/repo/ npm run build`: GitHub Pages build. In Git Bash, prefix `MSYS_NO_PATHCONV=1`.

## Structure
- `src/types/models.ts`: versioned models (`SCHEMA_VERSION`, currently 3)
- `src/db/database.ts`: Dexie schema, versions 1 to 3 and `migrateToV3`
- `src/db/defaults.ts`: default categories, day types, settings, accent colors
- `src/db/*Actions.ts`, `src/db/actions.ts`: every write goes through `mutate()`, which records undo
- `src/lib`: pure logic (dates, routine sync, day score, habits, quick add, suggestions, insights, planning, backup, motivation, focus timer), unit-tested
- `src/hooks`: live queries (`useDayOccurrences`, `useSuggestions` and others)
- `src/store`: Zustand app store (settings, undo, toasts, dialogs) and the persisted focus timer
- `src/components`: layout (sidebar, bottom nav, FAB), Modal, palette, toasts, background engines (focus, reminders)
- `src/features/<area>`: pages: dashboard (Today), routine, habits, todos, focus, goals, checkins (Journal), insights (with Review), motivation, onboarding, settings
- `src/index.css`: all styles; tokens at the top, light and dark via `[data-theme]`

## Rules
- Use React, TypeScript, Tailwind, Zustand, Dexie, React Router and date-fns.
- Keep all application data local to the browser; no backend, analytics or paid APIs.
- Use local date keys (`toDateKey`, `addDaysKey`); never call `toISOString()` for date-only values.
- Blocks may cross midnight: an end at or before the start means the next day. Use `durationMinutes` and `daySegments`.
- Occurrence ids are `${routineItemId}@${date}`. Past dates are history: sync only adds missing records there. `detached` marks a this-day-only change; `cancelled` means skipped for this day only.
- Status values: done 1, partly 0.5, skipped 0. Priority weights: high 3, medium 2, low 1. No score when nothing is scheduled.
- Streaks count scheduled days only; today never breaks a streak.
- Schema changes: bump `SCHEMA_VERSION`, add a Dexie version with an upgrade, update backup validation and tests.
- Confirm deletes, offer undo, validate imports and ask before replacing data.
- Charts: one hue, or the validated two-series pair, from `useVizColors`, with a table toggle on each.
- Build one phase at a time and run tests, lint and build before moving forward. Commit after each phase.
- Preserve dark/light/system theme, keyboard access, reduced motion and the 360px mobile layout.
