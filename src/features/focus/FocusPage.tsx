import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Bell, BellOff, Pause, Play, RotateCcw, Square } from 'lucide-react'
import { db } from '../../db/database'
import { getElapsedSeconds, getRemainingSeconds, pauseTimer, resumeTimer, type FocusTimerState } from '../../lib/focusTimer'
import type { Occurrence } from '../../types/models'
import { useAppStore } from '../../store/appStore'

const storageKey = 'daybloom-focus-timer'

export function FocusPage() {
  const [now, setNow] = useState(() => Date.now())
  const [occurrences, setOccurrences] = useState<Occurrence[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [focusMinutes, setFocusMinutes] = useState(25)
  const [breakMinutes, setBreakMinutes] = useState(5)
  const [notificationError, setNotificationError] = useState('')
  const settings = useAppStore((state) => state.settings)

  const [timer, setTimer] = useState<FocusTimerState>(() => {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      try { return JSON.parse(saved) as FocusTimerState } catch { /* Start a fresh timer. */ }
    }
    return { mode: 'pomodoro', running: false, startedAt: Date.now(), accumulatedSeconds: 0, targetSeconds: 25 * 60 }
  })

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(tick)
  }, [])

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(timer))
  }, [timer])

  useEffect(() => {
    if (!('indexedDB' in window)) return
    let active = true
    const today = new Date()
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    void db.occurrences.where('date').equals(key).toArray().then((saved) => {
      if (active) {
        setOccurrences(saved)
        setSelectedId(saved[0]?.id ?? '')
      }
    })
    return () => { active = false }
  }, [])

  const selected = occurrences.find((item) => item.id === selectedId)
  const elapsed = getElapsedSeconds(timer, now)
  const remaining = getRemainingSeconds(timer, now)
  const displaySeconds = timer.mode === 'pomodoro' ? remaining : elapsed
  const display = `${String(Math.floor(displaySeconds / 60)).padStart(2, '0')}:${String(displaySeconds % 60).padStart(2, '0')}`
  const progress = timer.mode === 'pomodoro'
    ? Math.max(0, Math.min(100, ((timer.targetSeconds - remaining) / timer.targetSeconds) * 100))
    : 100

  const toggleRunning = () => {
    setTimer((current) => current.running ? pauseTimer(current, Date.now()) : resumeTimer(current, Date.now()))
  }

  const reset = () => {
    setTimer({
      mode: timer.mode,
      running: false,
      startedAt: Date.now(),
      accumulatedSeconds: 0,
      targetSeconds: timer.mode === 'pomodoro' ? focusMinutes * 60 : 0,
    })
  }

  const setMode = (mode: FocusTimerState['mode']) => {
    setTimer({
      mode,
      running: false,
      startedAt: Date.now(),
      accumulatedSeconds: 0,
      targetSeconds: mode === 'pomodoro' ? focusMinutes * 60 : 0,
    })
  }

  const finish = async () => {
    const seconds = getElapsedSeconds(timer, Date.now())
    await db.focusSessions.put({
      id: crypto.randomUUID(),
      occurrenceId: selectedId || undefined,
      startedAt: timer.startedAt,
      elapsedSeconds: seconds,
      completed: true,
    })
    if (selected) {
      await db.occurrences.put({
        ...selected,
        actualMinutes: (selected.actualMinutes ?? 0) + Math.max(1, Math.round(seconds / 60)),
      })
    }
    setTimer({
      mode: timer.mode,
      running: false,
      startedAt: Date.now(),
      accumulatedSeconds: 0,
      targetSeconds: timer.mode === 'pomodoro' ? breakMinutes * 60 : 0,
    })
  }

  const enableReminders = async () => {
    if (!('Notification' in window)) {
      setNotificationError('Browser notifications are not supported here. In-app reminders will still appear while DayBloom is open.')
      return
    }
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      setNotificationError('Notifications are blocked. You can still use in-app reminders while this page is open.')
      return
    }
    setNotificationError('')
    useAppStore.setState((state) => ({
      settings: { ...state.settings, remindersEnabled: true },
    }))
  }

  const disableReminders = () => {
    useAppStore.setState((state) => ({
      settings: { ...state.settings, remindersEnabled: false },
    }))
  }

  const inQuietHours = useMemo(() => {
    const start = settings.quietHoursStart ?? '22:00'
    const end = settings.quietHoursEnd ?? '07:00'
    const current = `${String(new Date(now).getHours()).padStart(2, '0')}:${String(new Date(now).getMinutes()).padStart(2, '0')}`
    if (start <= end) return current >= start && current < end
    return current >= start || current < end
  }, [now, settings.quietHoursEnd, settings.quietHoursStart])

  return (
    <div className="page focus-page">
      <header className="page-header">
        <div><p className="eyebrow">One thing at a time</p><h1>Focus</h1></div>
      </header>

      <section className="focus-layout">
        <article className="focus-card card">
          <div className="focus-task">
            <label htmlFor="focus-task">Working on</label>
            <select id="focus-task" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              <option value="">Free focus</option>
              {occurrences.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
          <div className="focus-modes" role="tablist" aria-label="Timer mode">
            <button type="button" role="tab" aria-selected={timer.mode === 'pomodoro'} className={timer.mode === 'pomodoro' ? 'selected' : ''} onClick={() => setMode('pomodoro')}>Pomodoro</button>
            <button type="button" role="tab" aria-selected={timer.mode === 'stopwatch'} className={timer.mode === 'stopwatch' ? 'selected' : ''} onClick={() => setMode('stopwatch')}>Stopwatch</button>
          </div>
          <div className="timer-ring" style={{ '--progress': `${progress * 3.6}deg` } as CSSProperties}>
            <div><strong>{display}</strong><span>{timer.running ? 'In progress' : 'Ready'}</span></div>
          </div>
          <div className="timer-actions">
            <button type="button" className="timer-icon" aria-label="Reset timer" onClick={reset}><RotateCcw size={18} /></button>
            <button type="button" className="timer-main" aria-label={timer.running ? 'Pause timer' : 'Start timer'} onClick={toggleRunning}>{timer.running ? <Pause size={22} /> : <Play size={22} />}</button>
            <button type="button" className="timer-icon" aria-label="Finish session" onClick={() => void finish()}><Square size={17} /></button>
          </div>
        </article>

        <aside className="focus-settings card">
          <h2>Timer settings</h2>
          {timer.mode === 'pomodoro' && (
            <div className="form-grid">
              <label>Focus minutes<input type="number" min="1" max="180" value={focusMinutes} onChange={(event) => setFocusMinutes(Math.max(1, Number(event.target.value)))} /></label>
              <label>Break minutes<input type="number" min="1" max="60" value={breakMinutes} onChange={(event) => setBreakMinutes(Math.max(1, Number(event.target.value)))} /></label>
            </div>
          )}
          <h2>Reminders</h2>
          <p className="muted">Reminders work only while the app is open.</p>
          <div className="reminder-row">
            <button type="button" className="reminder-toggle" aria-pressed={settings.remindersEnabled} onClick={settings.remindersEnabled ? disableReminders : () => void enableReminders()}>
              {settings.remindersEnabled ? <Bell size={18} /> : <BellOff size={18} />}
              {settings.remindersEnabled ? 'Reminders on' : 'Turn on reminders'}
            </button>
            {settings.remindersEnabled && <span className={inQuietHours ? 'quiet-badge' : ''}>{inQuietHours ? 'Quiet hours' : 'Active'}</span>}
          </div>
          {notificationError && <p className="notification-error" role="alert">{notificationError}</p>}
          <div className="form-grid quiet-hours">
            <label>Quiet from<input type="time" value={settings.quietHoursStart ?? '22:00'} onChange={(event) => useAppStore.setState((state) => ({ settings: { ...state.settings, quietHoursStart: event.target.value } }))} /></label>
            <label>Until<input type="time" value={settings.quietHoursEnd ?? '07:00'} onChange={(event) => useAppStore.setState((state) => ({ settings: { ...state.settings, quietHoursEnd: event.target.value } }))} /></label>
          </div>
        </aside>
      </section>
    </div>
  )
}
