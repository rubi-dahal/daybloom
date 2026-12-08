import type { Category, DayType, Settings } from '../types/models'

/** Starter categories. These are labels, not data: rename or remove freely. */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-study', name: 'Study', color: 'lavender', order: 0 },
  { id: 'cat-college', name: 'College', color: 'sky', order: 1 },
  { id: 'cat-work', name: 'Work', color: 'peach', order: 2 },
  { id: 'cat-health', name: 'Health', color: 'mint', order: 3 },
  { id: 'cat-personal', name: 'Personal', color: 'pink', order: 4 },
  { id: 'cat-rest', name: 'Rest', color: 'stone', order: 5 },
]

export const DEFAULT_DAY_TYPES: DayType[] = [
  { id: 'day-college', name: 'College', color: 'sky', defaultWeekdays: [1, 2, 3, 4, 5], order: 0 },
  { id: 'day-holiday', name: 'Holiday', color: 'mint', defaultWeekdays: [0, 6], order: 1 },
  { id: 'day-exam', name: 'Exam', color: 'peach', defaultWeekdays: [], order: 2 },
]

export function defaultSettings(): Settings {
  return {
    id: 'settings',
    name: '',
    wakeTime: '07:00',
    sleepTime: '23:00',
    theme: 'system',
    weekStartsOn: 0,
    motivationEnabled: true,
    nepaliDateEnabled: false,
    reminders: {
      enabled: false,
      defaultLeadMinutes: 10,
      nightCheckInTime: '21:30',
      quietStart: '22:30',
      quietEnd: '07:00',
      snoozeMinutes: 10,
    },
    pomodoroFocusMinutes: 25,
    pomodoroBreakMinutes: 5,
    onboarded: false,
    dismissedSuggestions: {},
  }
}

/** Fills in any settings fields missing from an older or imported record. */
export function normalizeSettings(saved: Partial<Settings> | undefined): Settings {
  const defaults = defaultSettings()
  if (!saved) return defaults
  return {
    ...defaults,
    ...saved,
    id: 'settings',
    reminders: { ...defaults.reminders, ...(saved.reminders ?? {}) },
    dismissedSuggestions: { ...(saved.dismissedSuggestions ?? {}) },
  }
}

export const ACCENTS: Record<string, { label: string; fill: string; strong: string }> = {
  lavender: { label: 'Lavender', fill: '#C9B8FF', strong: '#6A4FC2' },
  mint: { label: 'Mint', fill: '#BFEBD6', strong: '#2F7A5B' },
  peach: { label: 'Peach', fill: '#FFD3BA', strong: '#9A4E24' },
  sky: { label: 'Sky', fill: '#BDE0FE', strong: '#2D6593' },
  pink: { label: 'Pink', fill: '#FFC8DD', strong: '#9C3962' },
  stone: { label: 'Stone', fill: '#E2DDEB', strong: '#5E5870' },
}
