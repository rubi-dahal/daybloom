import { useEffect } from 'react'
import { db } from '../db/database'
import { recordFocusSession } from '../db/focus'
import { advancePhase } from '../lib/focusTimer'
import { computeDueReminders } from '../lib/reminders'
import { getFired, getSnoozed, markFired } from '../lib/reminderState'
import { toDateKey } from '../lib/dates'
import { useAppStore } from '../store/appStore'
import { useFocusStore } from '../store/focusStore'

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

/** Shows a system notification when allowed. Returns whether it was shown. */
export function systemNotify(title: string, body: string): boolean {
  if (notificationPermission() !== 'granted') return false
  try {
    new Notification(title, { body, icon: '/pwa-192.png', tag: title })
    return true
  } catch {
    return false
  }
}

/**
 * Advances pomodoro phases on time, including phases that ended while the
 * tab was hidden or closed, and saves finished focus time to its task.
 */
function FocusEngine() {
  useEffect(() => {
    let busy = false
    const check = async () => {
      if (busy) return
      busy = true
      try {
        const { timer, setTimer } = useFocusStore.getState()
        const { settings } = useAppStore.getState()
        const result = advancePhase(timer, settings.pomodoroFocusMinutes, settings.pomodoroBreakMinutes, Date.now())
        if (result.state === timer) return
        setTimer(result.state)
        if (result.completedFocus) {
          await recordFocusSession({ target: timer.target, mode: 'pomodoro', ...result.completedFocus })
        }
        if (result.ended === 'focus') {
          const message = `Focus finished${timer.target ? ` for ${timer.target.title}` : ''}. Time for a ${settings.pomodoroBreakMinutes}-minute break.`
          useAppStore.getState().toast({ message, tone: 'success' })
          if (settings.reminders.enabled) systemNotify('Break time', message)
        } else if (result.ended === 'break') {
          useAppStore.getState().toast({ message: 'Break is over. Start the next focus round when ready.' })
          if (settings.reminders.enabled) systemNotify('Break is over', 'Start the next focus round when ready.')
        }
      } finally {
        busy = false
      }
    }
    void check()
    const timer = window.setInterval(() => void check(), 1000)
    const onVisible = () => void check()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return null
}

/** Checks reminders every 20 seconds while the app is open. */
function ReminderEngine() {
  useEffect(() => {
    const check = async () => {
      const { settings, pushAlert } = useAppStore.getState()
      if (!settings.reminders.enabled) return
      const now = new Date()
      const today = toDateKey(now)
      const [occurrences, habits, habitLogs, checkIn] = await Promise.all([
        db.occurrences.where('date').equals(today).toArray(),
        db.habits.toArray(),
        db.habitLogs.where('date').equals(today).toArray(),
        db.checkIns.get(today),
      ])
      const due = computeDueReminders({
        now, today, settings: settings.reminders, occurrences, habits, habitLogs, checkIn,
        fired: getFired(), snoozedUntil: getSnoozed(),
      })
      for (const reminder of due) {
        markFired(reminder.key)
        pushAlert({ key: reminder.key, title: reminder.title, body: reminder.body, href: reminder.href })
        systemNotify(reminder.title, reminder.body)
      }
    }
    void check()
    const timer = window.setInterval(() => void check(), 20_000)
    return () => window.clearInterval(timer)
  }, [])
  return null
}

export function BackgroundEngines() {
  return (
    <>
      <FocusEngine />
      <ReminderEngine />
    </>
  )
}
