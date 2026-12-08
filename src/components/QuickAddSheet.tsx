import { useNavigate } from 'react-router-dom'
import { CalendarDays, Flame, NotebookPen, Target } from 'lucide-react'
import { useAppStore } from '../store/appStore'
import { Modal } from './Modal'
import { QuickAddForm } from '../features/todos/QuickAddForm'

/** Opened by the floating add button or the N key. */
export function QuickAddSheet() {
  const open = useAppStore((state) => state.quickAddOpen)
  const setOpen = useAppStore((state) => state.setQuickAddOpen)
  const navigate = useNavigate()
  if (!open) return null
  const go = (to: string) => {
    setOpen(false)
    navigate(to)
  }
  return (
    <Modal title="Quick add" onClose={() => setOpen(false)}>
      <QuickAddForm autoFocus onAdded={() => setOpen(false)} />
      <div className="quick-links">
        <button type="button" className="quick-link" onClick={() => go('/routine?new=1')}><CalendarDays size={18} /> Routine block</button>
        <button type="button" className="quick-link" onClick={() => go('/habits?new=1')}><Flame size={18} /> Habit</button>
        <button type="button" className="quick-link" onClick={() => go('/goals?new=1')}><Target size={18} /> Goal</button>
        <button type="button" className="quick-link" onClick={() => go('/journal')}><NotebookPen size={18} /> Check-in</button>
      </div>
    </Modal>
  )
}
