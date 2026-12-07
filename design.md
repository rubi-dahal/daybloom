
# DayBloom: My Daily Routine Website

You are building a complete, polished web app for me. I am the only user. I want to enter my routine, follow it, track it, understand it and improve it. It should feel like a real product, not a college demo.

## How to work

1. Read this whole file first. Then show me a short plan and the folder structure, and wait for my OK.
2. Build **one phase at a time** (see Build phases). After each phase, run the tests and the build, fix errors, tell me what to click to check it, and wait.
3. Create a `CLAUDE.md` with the commands, structure and rules, and keep it updated.
4. Commit after each phase.
5. If something here is unclear or conflicts, ask me. Do not guess.

## Tech stack

- React + TypeScript + Vite
- Tailwind CSS
- React Router
- Zustand for state
- IndexedDB through Dexie for storage
- Recharts for charts
- dnd-kit for drag and drop
- date-fns for dates
- Framer Motion for small animations
- lucide-react for icons
- vite-plugin-pwa for install and offline use
- Vitest + React Testing Library for tests

No backend, login, paid API or analytics. All data stays in my browser.

## Features

### 1. Onboarding
- A short setup on first open: name, wake time, sleep time, college or work hours, top 3 goals
- Pick a starter template (College day, Exam week, Weekend, Blank), preview it and edit before saving
- Can be skipped

### 2. Today dashboard
- Greeting, date and day score
- "Now" card with the current block, time left and the next block
- Vertical timeline with a live current-time line
- Drag to move a block, drag its edge to resize, snapping to 5 minutes
- Free time gaps shown, with a button to fill them
- One-tap marking: done, partly, skipped
- Today's habits, to-dos and top 3 priorities
- Undo for the last action

### 3. Routine builder
- Tasks with title, category, start, end, priority, notes, linked goal and reminder
- Repeat: daily, selected weekdays, every N days, with start and end dates
- Skip or change a single day without changing the whole series
- **Day types** (College, Holiday, Exam), each with its own routine, assignable to any date
- Duplicate a day, save a day as a template
- Overlap warnings and a week grid view

### 4. Habits
- Yes/no, count (glasses of water) or duration (minutes of coding)
- Target per day or times per week
- Streaks, best streak and a yearly heatmap
- One "rest day" per week that does not break a streak (I can turn this off)

### 5. To-dos
- Date-specific to-dos with optional time, priority and subtasks
- Quick add that understands text like `revise algorithms tomorrow 7pm #study`
- Overdue list with one-tap reschedule
- Drag a to-do onto the timeline to give it a time

### 6. Focus mode
- Full-screen timer for the current task
- Pomodoro (25/5, editable) or free stopwatch
- Pause, resume and finish
- Time is saved to the task automatically
- The timer stays correct after a refresh or when the tab is in the background

### 7. Goals and exams
- Goals with a deadline, milestones and weekly target hours
- Linked tasks count toward the goal
- Exam countdown with chapters to tick off and a suggested daily study amount

### 8. Daily check-in and journal
- Morning: sleep and wake time, energy (1 to 5), top 3 priorities
- Night: mood (1 to 5), what went well, what to change tomorrow
- Searchable history

### 9. Insights
- Week, month and custom range
- Completion trend, time by category, planned vs actual, sleep consistency
- Best and worst day and hour for getting things done
- Mood and energy compared with sleep and completion. Describe these as patterns, not causes.
- Weekly review page with wins, misses and 3 suggested changes

### 10. Smart suggestions
Rule-based, calculated on my device. Each suggestion shows **why**, and has Apply, Dismiss and Undo.
- Task skipped 3+ times in its last 7 scheduled days: move it to a time where I finish more
- Actual time differs from planned by more than 25% across 5+ entries: change the length
- A day planned beyond my usual completion: move low-priority items
- Less than 7 hours planned for sleep: warn me
- Long study blocks without a break: add one
- Goal behind its weekly target: offer free slots

Never invent a pattern from too little data. Say how many more days are needed.

### 11. Motivation
- Points for finished tasks and habits, levels and badges
- A garden that grows as I stay consistent and pauses (never dies) when I miss days
- Gentle wording. No guilt messages.
- Can be turned off completely

### 12. Reminders
- Notifications before a task, for habits and for the night check-in
- Quiet hours and snooze
- Ask permission only when I turn them on
- Show a note that reminders work only while the app is open
- Show in-app alerts if notifications are blocked

### 13. Everywhere
- Command palette (Ctrl/Cmd + K) and keyboard shortcuts
- Search across tasks, to-dos and journal
- Export and import JSON, export CSV
- Weekly backup reminder
- Optional Nepali (BS) date next to the AD date
- Install as an app and use offline

## Design

- Soft pastel, calm and spacious, with large rounded cards used only where they group content
- Light: background `#FBF9FF`, text `#2E2A3B`
- Dark: background `#1C1A26`, text `#EDEAF7`
- Accents: lavender `#C9B8FF`, mint `#BFEBD6`, peach `#FFD3BA`, sky `#BDE0FE`, pink `#FFC8DD`
- Use dark text on pastel fills. Check contrast meets WCAG AA.
- Fonts: Nunito for headings, Inter for text
- Light, dark and system theme
- Laptop: sidebar and two columns. Phone: bottom navigation, a floating add button and swipe to mark done.
- Small celebration when the day is complete. Respect reduced motion.
- Helpful empty, loading and error states
- Every action also works with a keyboard, including moving blocks

## Data model

Define types for: `Category`, `RoutineItem`, `DayType`, `Occurrence`, `Habit`, `HabitLog`, `Todo`, `Goal`, `Exam`, `FocusSession`, `CheckIn`, `Settings`.

- `RoutineItem` is the repeating plan. `Occurrence` is one date's record and stores a copy of the title and times, so later edits never change history.
- Version the database schema and write migrations.

## Rules

- Use local date and time. Never use `toISOString()` to get a date key.
- The week starts on Sunday, and this is editable.
- Handle blocks that cross midnight, such as sleep.
- Status: done = 1, partly = 0.5, skipped = 0.
- Day score = completed weight / scheduled weight, where high priority = 3, medium = 2 and low = 1. With nothing scheduled, show no score.
- Streaks count only scheduled days. Today does not break a streak until it ends.
- Validate imported files and ask before replacing data.
- Confirm before deleting. Allow undo where possible.
- No fake data, except in templates I choose.

## Build phases

1. Setup, theme, layout, navigation, database
2. Routine builder, categories, day types
3. Today dashboard, timeline, marking, undo
4. Habits and to-dos
5. Focus mode and reminders
6. Check-ins, goals, exams
7. Insights and suggestions
8. Onboarding, motivation, command palette, search
9. PWA, backup, accessibility, performance, final polish

## Tests required

Write tests for repeat rules, midnight crossing, streaks, day score, suggestions, quick-add parsing and import/export.

## Finished when

- Every feature above works and survives a refresh
- It works at 360px phone width and on a laptop, in both themes
- No console errors; tests and `npm run build` pass
- Lighthouse accessibility score is 90 or higher
- `README.md` explains how to run it and deploy it free on Vercel or GitHub Pages