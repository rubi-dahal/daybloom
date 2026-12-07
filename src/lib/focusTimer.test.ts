import { describe, expect, it } from 'vitest'
import { getElapsedSeconds, getRemainingSeconds, pauseTimer, resumeTimer, type FocusTimerState } from './focusTimer'

describe('focus timer', () => {
  const pomodoro: FocusTimerState = {
    mode: 'pomodoro',
    running: true,
    startedAt: 1000,
    accumulatedSeconds: 10,
    targetSeconds: 1500,
  }

  it('uses wall-clock elapsed time after backgrounding', () => {
    expect(getElapsedSeconds(pomodoro, 61000)).toBe(70)
    expect(getRemainingSeconds(pomodoro, 61000)).toBe(1430)
  })

  it('pause and resume preserve elapsed time', () => {
    const paused = pauseTimer(pomodoro, 61000)
    expect(paused.running).toBe(false)
    expect(paused.accumulatedSeconds).toBe(70)
    const resumed = resumeTimer(paused, 70000)
    expect(resumed.running).toBe(true)
    expect(resumed.startedAt).toBe(70000)
  })
})
