export interface FocusTimerState {
  mode: 'pomodoro' | 'stopwatch'
  running: boolean
  startedAt: number
  accumulatedSeconds: number
  targetSeconds: number
}

export function getElapsedSeconds(state: FocusTimerState, now = Date.now()): number {
  if (state.mode === 'stopwatch') {
    return state.accumulatedSeconds + (state.running ? Math.max(0, Math.floor((now - state.startedAt) / 1000)) : 0)
  }
  if (!state.running) return state.accumulatedSeconds
  return state.accumulatedSeconds + Math.max(0, Math.floor((now - state.startedAt) / 1000))
}

export function getRemainingSeconds(state: FocusTimerState, now = Date.now()): number {
  if (state.mode === 'stopwatch') return getElapsedSeconds(state, now)
  return Math.max(0, state.targetSeconds - getElapsedSeconds(state, now))
}

export function pauseTimer(state: FocusTimerState, now = Date.now()): FocusTimerState {
  if (!state.running) return state
  return {
    ...state,
    running: false,
    accumulatedSeconds: getElapsedSeconds(state, now),
  }
}

export function resumeTimer(state: FocusTimerState, now = Date.now()): FocusTimerState {
  if (state.running) return state
  return { ...state, running: true, startedAt: now }
}
