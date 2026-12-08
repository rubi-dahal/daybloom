# DayBloom

DayBloom is a calm daily-routine planner that runs entirely in your browser. You plan your day on a timeline, follow habits, to-dos, goals and exams, run a focus timer, and see weekly patterns. Everything is stored on your own device: there is no account, no server and no tracking.

## What it does

- **Today**: a 24-hour timeline. Drag blocks to move them and drag their bottom edge to resize, both in 5-minute steps. Mark blocks done, partly done or skipped. Free gaps are highlighted. Blocks can run past midnight, and every change can be undone.
- **Routine**: blocks that repeat daily, on chosen weekdays or every N days. Day types (College, Holiday, Exam) can be assigned to any date. You can skip or change a block for one day only, duplicate a day, save templates, and see overlap warnings and a week grid.
- **Habits**: yes/no, count and duration habits, daily or weekly. Streaks count scheduled days only, with an optional rest day. Includes a year heatmap.
- **To-dos**: quick add understands text like `revise algorithms tomorrow 7pm #study !high`. Overdue items can be rescheduled in one click. Drag a to-do onto the timeline to schedule it.
- **Focus**: Pomodoro or stopwatch. It keeps running across refreshes and background tabs, and its time counts toward the linked block and goal.
- **Goals and exams**: weekly hour targets, milestones, exam countdowns, chapter checklists and a suggested study time per day.
- **Journal**: morning and night check-ins, searchable history.
- **Insights**: week, month or custom range charts, each with a table view; mood and energy patterns; a weekly review.
- **Smart suggestions**: six rules worked out on your device. Each one says why it's suggested and offers Apply, Dismiss and Undo. When there isn't enough data yet, it says how many more days it needs.
- **Motivation**: points, levels, badges and a garden that never wilts. It can be switched off.
- **Reminders**: in-app alerts plus optional browser notifications, with quiet hours and snooze. They work only while DayBloom is open in a tab.
- **Everywhere**:
  - Command palette (`Ctrl/Cmd + K`) and search.
  - Data: JSON backup and restore, CSV export and a weekly backup reminder.
  - Display: dark, light and system themes; optional Nepali (BS) date.
  - Install: works as an installable offline app (PWA).

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm test` | Run the unit and integration tests once |
| `npm run lint` | Check the code with oxlint |
| `npm run build` | Type-check and build the production site into `dist/` |
| `npm run preview` | Serve the built `dist/` folder locally |

## Deploy for free

The build is a static site, so any static host works. Two free options:

### Vercel

1. Push this project to a GitHub repository.
2. Sign in at [vercel.com](https://vercel.com) with GitHub and choose **Add New → Project**, then pick the repository.
3. Keep the detected settings: framework **Vite**, build command `npm run build`, output directory `dist`.
4. Click **Deploy**.

`vercel.json` sends every page address to `index.html`, so reloading a page such as `/habits` works.

### GitHub Pages

1. Push this project to a GitHub repository.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`, or run the **Deploy to GitHub Pages** workflow from the **Actions** tab.

The workflow in `.github/workflows/deploy-pages.yml` runs the tests, then builds with `BASE_PATH=/<repository-name>/`. The site appears at `https://<your-user>.github.io/<repository-name>/`. The build also writes a `404.html` copy of the app, so direct links to inner pages work.

To build for a sub-path yourself:

```bash
BASE_PATH=/daybloom/ npm run build
```

## Your data

- All data lives in your browser's IndexedDB storage, for this site only. Clearing site data or using a private window removes it.
- **Settings → Data** exports a full JSON backup and CSV files. A backup is validated before it's imported, and you're asked before anything is replaced.
- The database schema is versioned. Older data is migrated automatically when the app updates.

## Tech

React, TypeScript, Vite, Tailwind CSS, React Router, Zustand, Dexie (IndexedDB), Recharts, dnd-kit, date-fns, Framer Motion, lucide-react, vite-plugin-pwa, Vitest and React Testing Library.
