import { useState } from 'react'
import { Bell, BellOff, Info } from 'lucide-react'
import { updateSettings } from '../../db/actions'
import { useAppStore } from '../../store/appStore'
import { PageHeader, Segmented, Switch } from '../../components/ui'
import { notificationPermission, systemNotify } from '../../components/BackgroundEngines'
import { WEEKDAY_LONG } from '../../lib/dates'
import type { ReminderSettings, Settings } from '../../types/models'
import { DataSection } from './DataSection'

export function SettingsPage() {
  const settings = useAppStore((state) => state.settings)
  const [permission, setPermission] = useState(notificationPermission())
  const setReminders = (patch: Partial<ReminderSettings>) => void updateSettings({ reminders: { ...settings.reminders, ...patch } })

  const enableReminders = async (enabled: boolean) => {
    if (!enabled) {
      setReminders({ enabled: false })
      return
    }
    // Ask for permission only now, when reminders are turned on.
    let result = notificationPermission()
    if (result === 'default') {
      try {
        result = await Notification.requestPermission()
      } catch {
        result = notificationPermission()
      }
    }
    setPermission(result)
    setReminders({ enabled: true })
  }

  const testReminder = () => {
    const shown = systemNotify('DayBloom reminder', 'This is how reminders will look.')
    useAppStore.getState().pushAlert({ key: `test:${Date.now()}`, title: 'Test reminder', body: shown ? 'A system notification was sent too.' : 'Notifications are blocked or unavailable, so reminders appear here in the app.' })
  }

  return (
    <div className="page settings-page">
      <PageHeader eyebrow="Make it yours" title="Settings" />

      <div className="settings-grid">
        <section className="card settings-card" aria-labelledby="profile-title">
          <h2 id="profile-title">Profile and day</h2>
          <label className="field">Name<input defaultValue={settings.name} maxLength={40} onBlur={(event) => void updateSettings({ name: event.target.value.trim() })} placeholder="What should DayBloom call you?" /></label>
          <div className="form-grid">
            <label className="field">Wake time<input type="time" value={settings.wakeTime} onChange={(event) => event.target.value && void updateSettings({ wakeTime: event.target.value })} /></label>
            <label className="field">Sleep time<input type="time" value={settings.sleepTime} onChange={(event) => event.target.value && void updateSettings({ sleepTime: event.target.value })} /></label>
            <label className="field">College or work starts<input type="time" value={settings.workStart ?? ''} onChange={(event) => void updateSettings({ workStart: event.target.value || undefined })} /></label>
            <label className="field">College or work ends<input type="time" value={settings.workEnd ?? ''} onChange={(event) => void updateSettings({ workEnd: event.target.value || undefined })} /></label>
          </div>
          <p className="hint small">Wake and sleep times frame the free gaps on Today and the sleep check in suggestions.</p>
        </section>

        <section className="card settings-card" aria-labelledby="look-title">
          <h2 id="look-title">Look and calendar</h2>
          <div className="field">
            <span id="theme-label">Theme</span>
            <Segmented<Settings['theme']> label="Theme" value={settings.theme} onChange={(theme) => void updateSettings({ theme })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} />
          </div>
          <label className="field">Week starts on
            <select value={settings.weekStartsOn} onChange={(event) => void updateSettings({ weekStartsOn: Number(event.target.value) as Settings['weekStartsOn'] })}>
              {WEEKDAY_LONG.map((day, index) => <option key={day} value={index}>{day}</option>)}
            </select>
          </label>
          <Switch checked={settings.nepaliDateEnabled} onChange={(value) => void updateSettings({ nepaliDateEnabled: value })} label="Show Nepali (BS) date" description="Shown next to the AD date on Today and in the journal." />
          <Switch checked={settings.motivationEnabled} onChange={(value) => void updateSettings({ motivationEnabled: value })} label="Points, badges and garden" description="Turn off to hide every motivation feature." />
        </section>

        <section className="card settings-card" aria-labelledby="reminders-title">
          <h2 id="reminders-title">Reminders</h2>
          <div className="notice notice-info"><Info size={16} aria-hidden="true" /><span>Reminders work only while DayBloom is open in a tab or as an installed app.</span></div>
          <Switch checked={settings.reminders.enabled} onChange={(value) => void enableReminders(value)} label="Turn on reminders" description="Before blocks that have a reminder, for habits with a reminder time and for the night check-in." />
          {settings.reminders.enabled && (permission === 'denied' || permission === 'unsupported') && (
            <div className="notice notice-warning" role="status">
              <BellOff size={16} aria-hidden="true" />
              <span>{permission === 'denied' ? 'Notifications are blocked in this browser.' : 'This browser does not support notifications.'} Reminders will still appear as alerts inside DayBloom.</span>
            </div>
          )}
          {settings.reminders.enabled && permission === 'granted' && (
            <p className="hint small"><Bell size={14} aria-hidden="true" /> System notifications are allowed.</p>
          )}
          <div className="form-grid">
            <label className="field">Night check-in at<input type="time" value={settings.reminders.nightCheckInTime} onChange={(event) => event.target.value && setReminders({ nightCheckInTime: event.target.value })} /></label>
            <label className="field">Snooze length (min)<input type="number" min={1} max={120} value={settings.reminders.snoozeMinutes} onChange={(event) => setReminders({ snoozeMinutes: Math.min(120, Math.max(1, Number(event.target.value) || 10)) })} /></label>
            <label className="field">Quiet from<input type="time" value={settings.reminders.quietStart} onChange={(event) => event.target.value && setReminders({ quietStart: event.target.value })} /></label>
            <label className="field">Quiet until<input type="time" value={settings.reminders.quietEnd} onChange={(event) => event.target.value && setReminders({ quietEnd: event.target.value })} /></label>
          </div>
          <p className="hint small">Nothing reminds you during quiet hours. Set a reminder on a block in the routine builder, or a time on a habit.</p>
          <button type="button" className="soft-button" onClick={testReminder} disabled={!settings.reminders.enabled}>Send a test reminder</button>
        </section>

        <DataSection />
      </div>
    </div>
  )
}
