import { useEffect, useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Coffee, Maximize2, Minimize2, Pause, Play, RotateCcw, Square, Timer } from 'lucide-react'
import { db } from '../../db/database'
import { updateSettings } from '../../db/actions'
import { recordFocusSession } from '../../db/focus'
import { useNow, useTodayKey } from '../../hooks/useData'
import { formatDuration, formatTime } from '../../lib/dates'
import { formatClock, getElapsedSeconds, getRemainingSeconds, idleTimer, pauseTimer, startTimer, type FocusTarget } from '../../lib/focusTimer'
import { useFocusStore } from '../../store/focusStore'
import { confirmAction, useAppStore } from '../../store/appStore'
import { PageHeader, Segmented } from '../../components/ui'

export function FocusPage() {
  const today = useTodayKey()
  const settings = useAppStore((state) => state.settings)
  const { timer, setTimer } = useFocusStore()
  const now = useNow(500).getTime()
  const [fullscreen, setFullscreen] = useState(false)
  const occurrences = useLiveQuery(() => db.occurrences.where('date').equals(today).filter((item) => !item.cancelled).sortBy('startTime'), [today]) ?? []
  const todos = useLiveQuery(() => db.todos.where('date').equals(today).filter((todo) => !todo.completed && !todo.occurrenceId).toArray(), [today]) ?? []
  const sessions = useLiveQuery(() => db.focusSessions.where('date').equals(today).reverse().sortBy('startedAt'), [today]) ?? []

  const elapsed = getElapsedSeconds(timer, now)
  const remaining = getRemainingSeconds(timer, now)
  const display = timer.mode === 'pomodoro' ? remaining : elapsed
  const progress = timer.mode === 'pomodoro' && timer.targetSeconds > 0 ? Math.min(1, elapsed / timer.targetSeconds) : (elapsed % 3600) / 3600
  const isIdle = !timer.running && timer.accumulatedSeconds === 0
  const onBreak = timer.mode === 'pomodoro' && timer.phase === 'break'
  const totalToday = sessions.reduce((sum, session) => sum + session.seconds, 0)

  const targetValue = timer.target?.occurrenceId ? `occ:${timer.target.occurrenceId}` : timer.target?.todoId ? `todo:${timer.target.todoId}` : ''
  const chooseTarget = (value: string) => {
    let target: FocusTarget | null = null
    if (value.startsWith('occ:')) {
      const occurrence = occurrences.find((item) => item.id === value.slice(4))
      if (occurrence) target = { title: occurrence.title, occurrenceId: occurrence.id, goalId: occurrence.goalId, todoId: occurrence.todoId }
    } else if (value.startsWith('todo:')) {
      const todo = todos.find((item) => item.id === value.slice(5))
      if (todo) target = { title: todo.title, todoId: todo.id }
    }
    setTimer((current) => ({ ...current, target }))
  }

  const setMode = (mode: 'pomodoro' | 'stopwatch') => setTimer(idleTimer(mode, settings.pomodoroFocusMinutes, timer.target))

  const toggle = () => setTimer((current) => (current.running ? pauseTimer(current) : startTimer(current)))

  const finish = async () => {
    const current = useFocusStore.getState().timer
    if (current.phase === 'break') {
      setTimer(idleTimer('pomodoro', settings.pomodoroFocusMinutes, current.target))
      return
    }
    const seconds = getElapsedSeconds(current)
    const saved = await recordFocusSession({ target: current.target, mode: current.mode, startedAt: current.phaseStartedAt ?? Date.now() - seconds * 1000, endedAt: Date.now(), seconds })
    setTimer(idleTimer(current.mode, settings.pomodoroFocusMinutes, current.target))
    useAppStore.getState().toast({
      message: saved ? `Saved ${formatDuration(saved.seconds / 60)}${current.target ? ` to ${current.target.title}` : ''}.` : 'Sessions under a minute are not saved.',
      tone: saved ? 'success' : 'info',
    })
  }

  const reset = async () => {
    if (elapsed >= 60 && timer.phase === 'focus') {
      const ok = await confirmAction({ title: 'Reset without saving?', message: `${formatDuration(elapsed / 60)} of focus will not be saved. Use Finish to save it.`, confirmLabel: 'Reset' })
      if (!ok) return
    }
    setTimer(idleTimer(timer.mode, settings.pomodoroFocusMinutes, timer.target))
  }

  const toggleFullscreen = async () => {
    const next = !fullscreen
    setFullscreen(next)
    try {
      if (next && !document.fullscreenElement) await document.documentElement.requestFullscreen?.()
      if (!next && document.fullscreenElement) await document.exitFullscreen?.()
    } catch {
      // The overlay still works without the browser's full screen.
    }
  }

  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) setFullscreen(false) }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  // Space starts/pauses, F toggles full screen.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : document.body
      if (target.closest('input, select, textarea, [role="dialog"]') || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === ' ' && !target.closest('button')) {
        event.preventDefault()
        toggle()
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault()
        void toggleFullscreen()
      } else if (event.key === 'Escape' && fullscreen) {
        void toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    const base = 'DayBloom'
    document.title = timer.running ? `${formatClock(display)} · ${onBreak ? 'Break' : timer.target?.title ?? 'Focus'} · ${base}` : `Focus · ${base}`
    return () => { document.title = base }
  }, [display, timer.running, timer.target, onBreak])

  return (
    <div className={`page focus-page ${fullscreen ? 'focus-fullscreen' : ''}`}>
      {!fullscreen && <PageHeader eyebrow="One thing at a time" title="Focus" />}

      <div className="focus-layout">
        <section className={`card focus-card ${onBreak ? 'on-break' : ''}`} aria-label="Focus timer">
          {!fullscreen && (
            <div className="focus-controls-top">
              <Segmented label="Timer mode" value={timer.mode} onChange={(mode) => (isIdle ? setMode(mode) : undefined)} options={[{ value: 'pomodoro', label: `Pomodoro ${settings.pomodoroFocusMinutes}/${settings.pomodoroBreakMinutes}` }, { value: 'stopwatch', label: 'Stopwatch' }]} />
              {!isIdle && <span className="hint small">Finish or reset to switch mode.</span>}
            </div>
          )}

          <label className="focus-task">
            <span>{onBreak ? 'Taking a break from' : 'Working on'}</span>
            <select value={targetValue} onChange={(event) => chooseTarget(event.target.value)} disabled={!isIdle && !!timer.target}>
              <option value="">Free focus</option>
              {occurrences.length > 0 && (
                <optgroup label="Today’s blocks">
                  {occurrences.map((item) => <option key={item.id} value={`occ:${item.id}`}>{formatTime(item.startTime)} · {item.title}</option>)}
                </optgroup>
              )}
              {todos.length > 0 && (
                <optgroup label="To-dos">
                  {todos.map((todo) => <option key={todo.id} value={`todo:${todo.id}`}>{todo.title}</option>)}
                </optgroup>
              )}
              {timer.target && !targetValue && <option value="">{timer.target.title}</option>}
            </select>
          </label>

          <div className="timer-ring" style={{ '--progress': `${progress * 360}deg` } as CSSProperties} role="timer" aria-live="off" aria-label={`${timer.mode === 'pomodoro' ? 'Time left' : 'Time elapsed'}: ${formatClock(display)}`}>
            <div className="timer-face">
              <span className="timer-phase">{onBreak ? <><Coffee size={14} aria-hidden="true" /> Break</> : timer.mode === 'pomodoro' ? 'Focus' : 'Stopwatch'}</span>
              <strong>{formatClock(display)}</strong>
              <span className="timer-state">{timer.running ? 'Running' : isIdle ? 'Ready' : 'Paused'}</span>
            </div>
          </div>

          <div className="timer-actions">
            <button type="button" className="timer-icon" aria-label="Reset timer" onClick={() => void reset()} disabled={isIdle}><RotateCcw size={18} /></button>
            <button type="button" className="timer-main" aria-label={timer.running ? 'Pause' : isIdle ? 'Start' : 'Resume'} onClick={toggle}>
              {timer.running ? <Pause size={26} /> : <Play size={26} />}
            </button>
            <button type="button" className="timer-icon" aria-label={onBreak ? 'End break' : 'Finish and save'} onClick={() => void finish()} disabled={isIdle && !onBreak}><Square size={17} /></button>
          </div>
          <p className="timer-labels" aria-hidden="true"><span>Reset</span><span>{timer.running ? 'Pause' : isIdle ? 'Start' : 'Resume'}</span><span>{onBreak ? 'End break' : 'Finish'}</span></p>

          <button type="button" className="ghost-button fullscreen-toggle" onClick={() => void toggleFullscreen()} aria-keyshortcuts="F">
            {fullscreen ? <><Minimize2 size={16} /> Exit full screen</> : <><Maximize2 size={16} /> Full screen</>}
          </button>
          <p className="hint small text-center">Space to start or pause · F for full screen. The timer keeps time in the background and after a refresh.</p>
        </section>

        {!fullscreen && (
          <aside className="focus-side">
            <section className="card side-card" aria-labelledby="pomodoro-title">
              <h2 id="pomodoro-title">Pomodoro lengths</h2>
              <div className="form-grid">
                <label className="field">Focus (min)
                  <input type="number" min={5} max={180} value={settings.pomodoroFocusMinutes} onChange={(event) => void updateSettings({ pomodoroFocusMinutes: Math.min(180, Math.max(1, Number(event.target.value) || 25)) })} />
                </label>
                <label className="field">Break (min)
                  <input type="number" min={1} max={60} value={settings.pomodoroBreakMinutes} onChange={(event) => void updateSettings({ pomodoroBreakMinutes: Math.min(60, Math.max(1, Number(event.target.value) || 5)) })} />
                </label>
              </div>
              <p className="hint small">New lengths apply from the next round.</p>
            </section>
            <section className="card side-card" aria-labelledby="sessions-title">
              <div className="card-heading-row"><h2 id="sessions-title">Today</h2><span className="count-pill">{formatDuration(totalToday / 60)}</span></div>
              {sessions.length === 0 ? <p className="muted small">No focus sessions yet today. Finished time is saved to its task automatically.</p> : (
                <ul className="session-list">
                  {sessions.map((session) => (
                    <li key={session.id}>
                      <Timer size={14} aria-hidden="true" />
                      <span>{session.title}</span>
                      <small>{formatDuration(session.seconds / 60)}</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        )}
      </div>
    </div>
  )
}
