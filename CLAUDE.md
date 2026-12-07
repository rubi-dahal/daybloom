# DayBloom

## Commands
- `npm install`
- `npm run dev`
- `npm run build`
- `npm run lint`
- `npm test`

## Structure
- `src/components`: shared app layout and UI
- `src/features`: feature pages
- `src/store`: Zustand application state
- `src/db`: Dexie/IndexedDB schema
- `src/types`: versioned application models

## Rules
- Use React, TypeScript, Tailwind, Zustand, Dexie, React Router and date-fns.
- Keep all application data local to the browser.
- Use local date keys; never call `toISOString()` for date-only values.
- Build one phase at a time and run tests/build before moving forward.
- Preserve dark/light/system theme and the 360px mobile layout.
