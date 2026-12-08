import { AnimatePresence, motion } from 'framer-motion'
import { Bell, RotateCcw, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { undoLast, useAppStore } from '../store/appStore'
import { Modal } from './Modal'
import { snoozeReminder } from '../lib/reminderState'

export function Toasts() {
  const toasts = useAppStore((state) => state.toasts)
  const dismiss = useAppStore((state) => state.dismissToast)
  return (
    <div className="toast-region" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className={`toast toast-${toast.tone ?? 'info'}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
          >
            <span>{toast.message}</span>
            {toast.undoable && (
              <button type="button" className="toast-action" onClick={() => { dismiss(toast.id); void undoLast() }}>
                <RotateCcw size={14} /> Undo
              </button>
            )}
            {toast.action && toast.actionLabel && (
              <button type="button" className="toast-action" onClick={() => { dismiss(toast.id); toast.action?.() }}>{toast.actionLabel}</button>
            )}
            <button type="button" className="toast-close" aria-label="Dismiss message" onClick={() => dismiss(toast.id)}><X size={14} /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function ConfirmHost() {
  const request = useAppStore((state) => state.confirmRequest)
  if (!request) return null
  return (
    <Modal
      title={request.title}
      size="sm"
      onClose={() => request.resolve(false)}
      footer={(
        <>
          <button type="button" className="ghost-button" onClick={() => request.resolve(false)}>Cancel</button>
          <button type="button" data-autofocus className={request.tone === 'danger' ? 'danger-button' : 'primary-button'} onClick={() => request.resolve(true)}>
            {request.confirmLabel}
          </button>
        </>
      )}
    >
      <p className="muted">{request.message}</p>
    </Modal>
  )
}

/** In-app reminder alerts: always shown, even when notifications are blocked. */
export function AlertsHost() {
  const alerts = useAppStore((state) => state.alerts)
  const dismiss = useAppStore((state) => state.dismissAlert)
  const snoozeMinutes = useAppStore((state) => state.settings.reminders.snoozeMinutes)
  const navigate = useNavigate()
  if (alerts.length === 0) return null
  return (
    <div className="alert-region" role="region" aria-label="Reminders">
      {alerts.map((alert) => (
        <div className="reminder-alert" role="alert" key={alert.id}>
          <div className="reminder-alert-icon"><Bell size={16} /></div>
          <div className="reminder-alert-text">
            <strong>{alert.title}</strong>
            <span>{alert.body}</span>
            <div className="reminder-alert-actions">
              {alert.href && <button type="button" className="text-button" onClick={() => { dismiss(alert.id); navigate(alert.href!) }}>Open</button>}
              <button type="button" className="text-button" onClick={() => { snoozeReminder(alert.key, snoozeMinutes); dismiss(alert.id) }}>Snooze {snoozeMinutes} min</button>
            </div>
          </div>
          <button type="button" className="toast-close" aria-label={`Dismiss reminder: ${alert.title}`} onClick={() => dismiss(alert.id)}><X size={14} /></button>
        </div>
      ))}
    </div>
  )
}
