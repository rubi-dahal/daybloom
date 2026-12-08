/**
 * Wall-clock focus timer. Elapsed time is always derived from timestamps, so
 * the display stays correct after a refresh or while the tab is in the
 * background (browsers throttle intervals there, but Date.now() keeps going).
 */
export interface FocusTarget {
  title: string
  occurrenceId?: string
  todoId?: string
  goalId?: string
}

export interface FocusTimerState {
  mode: 'pomodoro' | 'stopwatch'
  phase: 'focus' | 'break'
  running: boolean
  /** When the current running stretch began (ms). */
  startedAt: number
  /** Seconds banked from earlier stretches of this phase. */
  accumulatedSeconds: number
  /** Phase length in seconds (pomodoro only). */
  targetSeconds: number
  /** Wall-clock start of the current focus phase, for the session record. */
  phaseStartedAt: number | null
  target: FocusTarget | null
}

export function idleTimer(mode: FocusTimerState['mode'], focusMinutes: number, target: FocusTarget | null = null): FocusTimerState {
  return {
    mode,
    phase: 'focus',
    running: false,
    startedAt: 0,
    accumulatedSeconds: 0,
    targetSeconds: mode === 'pomodoro' ? Math.round(focusMinutes * 60) : 0,
    phaseStartedAt: null,
    target,
  }
}

export function getElapsedSeconds(state: FocusTimerState, now = Date.now()): number {
  const live = state.running ? Math.max(0, Math.floor((now - state.startedAt) / 1000)) : 0
  return state.accumulatedSeconds + live
}

export function getRemainingSeconds(state: FocusTimerState, now = Date.now()): number {
  if (state.mode === 'stopwatch') return getElapsedSeconds(state, now)
  return Math.max(0, state.targetSeconds - getElapsedSeconds(state, now))
}

export function startTimer(state: FocusTimerState, now = Date.now()): FocusTimerState {
  if (state.running) return state
  return {
    ...state,
    running: true,
    startedAt: now,
    phaseStartedAt: state.phaseStartedAt ?? now,
  }
}

export function pauseTimer(state: FocusTimerState, now = Date.now()): FocusTimerState {
  if (!state.running) return state
  return { ...state, running: false, accumulatedSeconds: getElapsedSeconds(state, now) }
}

export const resumeTimer = startTimer

/** Timestamp (ms) at which the running pomodoro phase ends, or null. */
export function phaseEndsAt(state: FocusTimerState): number | null {
  if (state.mode !== 'pomodoro' || !state.running) return null
  return state.startedAt + (state.targetSeconds - state.accumulatedSeconds) * 1000
}

export interface PhaseAdvance {
  state: FocusTimerState
  /** A focus phase that finished and should be saved. */
  completedFocus: { startedAt: number; endedAt: number; seconds: number } | null
  /** The phase that just ended, for a gentle notification. */
  ended: 'focus' | 'break' | null
}

/**
 * Moves a pomodoro past any phase that has ended, even long ago. A finished
 * focus phase starts the break automatically, timed from when focus ended.
 * A finished break waits for you to start the next focus phase.
 */
export function advancePhase(state: FocusTimerState, focusMinutes: number, breakMinutes: number, now = Date.now()): PhaseAdvance {
  const endsAt = phaseEndsAt(state)
  if (endsAt === null || now < endsAt) return { state, completedFocus: null, ended: null }

  if (state.phase === 'focus') {
    const completedFocus = {
      startedAt: state.phaseStartedAt ?? endsAt - state.targetSeconds * 1000,
      endedAt: endsAt,
      seconds: state.targetSeconds,
    }
    const breakState: FocusTimerState = {
      ...state,
      phase: 'break',
      running: true,
      startedAt: endsAt,
      accumulatedSeconds: 0,
      targetSeconds: Math.round(breakMinutes * 60),
      phaseStartedAt: endsAt,
    }
    const next = advancePhase(breakState, focusMinutes, breakMinutes, now)
    return { state: next.state, completedFocus, ended: next.ended ?? 'focus' }
  }

  return {
    state: { ...idleTimer('pomodoro', focusMinutes, state.target) },
    completedFocus: null,
    ended: 'break',
  }
}

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  const mmss = `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return hours > 0 ? `${hours}:${mmss}` : mmss
}
