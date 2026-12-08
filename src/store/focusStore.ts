import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { idleTimer, type FocusTimerState } from '../lib/focusTimer'

interface FocusStore {
  timer: FocusTimerState
  setTimer: (timer: FocusTimerState | ((current: FocusTimerState) => FocusTimerState)) => void
}

/** Persisted to localStorage so the timer survives a refresh. */
export const useFocusStore = create<FocusStore>()(
  persist(
    (set) => ({
      timer: idleTimer('pomodoro', 25),
      setTimer: (timer) => set((state) => ({ timer: typeof timer === 'function' ? timer(state.timer) : timer })),
    }),
    { name: 'daybloom-focus-timer', version: 2, migrate: () => ({ timer: idleTimer('pomodoro', 25) }) },
  ),
)
