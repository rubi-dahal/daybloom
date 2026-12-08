import { useLiveQuery } from 'dexie-react-hooks'
import { HardDriveDownload } from 'lucide-react'
import { db } from '../../db/database'
import { updateSettings } from '../../db/actions'
import { useAppStore } from '../../store/appStore'
import { exportJson } from '../settings/DataSection'
import { Link } from 'react-router-dom'
import { useSuggestions } from '../../hooks/useSuggestions'
import { SuggestionItem } from '../insights/SuggestionsPanel'

const WEEK = 7 * 86_400_000

/** Weekly backup nudge: shown once there is data and the last backup is over a week old. */
function BackupReminder() {
  const settings = useAppStore((state) => state.settings)
  // When the oldest saved item was created; the first reminder waits a week from then.
  const firstUse = useLiveQuery(async () => {
    const stamps = [...(await db.routineItems.toArray()), ...(await db.todos.toArray()), ...(await db.goals.toArray())].map((row) => row.createdAt).filter((stamp) => stamp > 0)
    return stamps.length ? Math.min(...stamps) : null
  }, [])
  const now = Date.now()
  const due = Boolean(firstUse)
    && now - (settings.lastBackupAt ?? firstUse ?? now) > WEEK
    && (!settings.backupReminderSnoozedUntil || now > settings.backupReminderSnoozedUntil)
  if (!due) return null
  return (
    <div className="notice notice-soft banner" role="status">
      <HardDriveDownload size={18} aria-hidden="true" />
      <span>{settings.lastBackupAt ? 'It’s been over a week since your last backup.' : 'Your data lives only in this browser.'} A quick backup keeps it safe.</span>
      <div className="banner-actions">
        <button type="button" className="soft-button small" onClick={() => void exportJson()}>Back up now</button>
        <button type="button" className="text-button" onClick={() => void updateSettings({ backupReminderSnoozedUntil: now + 3 * 86_400_000 })}>Later</button>
      </div>
    </div>
  )
}

export function TodayExtras({ isToday }: { date: string; isToday: boolean }) {
  if (!isToday) return null
  return (
    <div className="today-extras">
      <BackupReminder />
      <TopSuggestion />
    </div>
  )
}

/** The most useful suggestion, shown on Today. The rest live on Insights. */
function TopSuggestion() {
  const { suggestions } = useSuggestions()
  if (suggestions.length === 0) return null
  return (
    <section className="card top-suggestion" aria-label="Suggestion">
      <ul className="suggestion-list"><SuggestionItem suggestion={suggestions[0]} /></ul>
      {suggestions.length > 1 && <Link className="text-button" to="/insights">{suggestions.length - 1} more suggestion{suggestions.length === 2 ? "" : "s"}</Link>}
    </section>
  )
}
