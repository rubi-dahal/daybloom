import { describe, expect, it } from 'vitest'
import { advancePhase, formatClock, getElapsedSeconds, getRemainingSeconds, idleTimer, pauseTimer, startTimer } from './focusTimer'

const T0 = 1_800_000_000_000
const min = (m: number) => m * 60_000

describe('focus timer', () => {
  it('counts from wall-clock time, so a reload or background tab loses nothing', () => {
    const running = startTimer(idleTimer('pomodoro', 25), T0)
    // A saved state read back later gives the same answer as a live one.
    const restored = JSON.parse(JSON.stringify(running))
    expect(getRemainingSeconds(restored, T0 + min(10))).toBe(15 * 60)
  })

  it('pauses and resumes without counting the pause', () => {
    let state = startTimer(idleTimer('pomodoro', 25), T0)
    state = pauseTimer(state, T0 + min(5))
    expect(getElapsedSeconds(state, T0 + min(60))).toBe(300)
    state = startTimer(state, T0 + min(60))
    expect(getRemainingSeconds(state, T0 + min(70))).toBe(10 * 60)
  })

  it('runs as a stopwatch counting up', () => {
    const state = startTimer(idleTimer('stopwatch', 25), T0)
    expect(getRemainingSeconds(state, T0 + 90_000)).toBe(90)
    expect(formatClock(3725)).toBe('1:02:05')
    expect(formatClock(90)).toBe('01:30')
  })

  it('finishes focus into a break, even if the tab was closed when it ended', () => {
    const state = startTimer(idleTimer('pomodoro', 25), T0)
    const result = advancePhase(state, 25, 5, T0 + min(27))
    expect(result.completedFocus).toEqual({ startedAt: T0, endedAt: T0 + min(25), seconds: 1500 })
    expect(result.ended).toBe('focus')
    expect(result.state).toMatchObject({ phase: 'break', running: true, startedAt: T0 + min(25) })
    expect(getRemainingSeconds(result.state, T0 + min(27))).toBe(180)
  })

  it('returns to a ready focus phase after a missed break', () => {
    const state = startTimer(idleTimer('pomodoro', 25), T0)
    const result = advancePhase(state, 25, 5, T0 + min(90))
    expect(result.completedFocus?.seconds).toBe(1500)
    expect(result.state).toMatchObject({ phase: 'focus', running: false, targetSeconds: 1500 })
  })

  it('does nothing before the phase ends', () => {
    const state = startTimer(idleTimer('pomodoro', 25), T0)
    expect(advancePhase(state, 25, 5, T0 + min(10))).toEqual({ state, completedFocus: null, ended: null })
  })
})
