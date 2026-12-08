import { create } from 'zustand'
import type { Settings } from '../types/models'
import { defaultSettings } from '../db/defaults'

export interface UndoEntry {
  id: string
  label: string
  run: () => Promise<void> | void
}

export interface Toast {
  id: string
  message: string
  tone?: 'info' | 'success' | 'warning'
  actionLabel?: string
  action?: () => void
  /** Offer the newest undo entry with this toast. */
  undoable?: boolean
}

export interface InAppAlert {
  id: string
  key: string
  title: string
  body: string
  href?: string
}

export interface ConfirmRequest {
  title: string
  message: string
  confirmLabel: string
  tone: 'danger' | 'default'
  resolve: (value: boolean) => void
}

interface AppState {
  ready: boolean
  loadError: string | null
  settings: Settings
  undoStack: UndoEntry[]
  toasts: Toast[]
  alerts: InAppAlert[]
  confirmRequest: ConfirmRequest | null
  paletteOpen: boolean
  quickAddOpen: boolean
  shortcutsOpen: boolean
  celebrating: boolean
  setSettingsLocal: (settings: Settings) => void
  pushUndo: (label: string, run: UndoEntry['run']) => void
  popUndo: () => UndoEntry | undefined
  toast: (toast: Omit<Toast, 'id'>) => void
  dismissToast: (id: string) => void
  pushAlert: (alert: Omit<InAppAlert, 'id'>) => void
  dismissAlert: (id: string) => void
  setPaletteOpen: (open: boolean) => void
  setQuickAddOpen: (open: boolean) => void
  setShortcutsOpen: (open: boolean) => void
  setCelebrating: (value: boolean) => void
}

const id = () => crypto.randomUUID()

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  loadError: null,
  settings: defaultSettings(),
  undoStack: [],
  toasts: [],
  alerts: [],
  confirmRequest: null,
  paletteOpen: false,
  quickAddOpen: false,
  shortcutsOpen: false,
  celebrating: false,
  setSettingsLocal: (settings) => set({ settings }),
  pushUndo: (label, run) => set((state) => ({ undoStack: [...state.undoStack.slice(-19), { id: id(), label, run }] })),
  popUndo: () => {
    const stack = get().undoStack
    const last = stack.at(-1)
    if (last) set({ undoStack: stack.slice(0, -1) })
    return last
  },
  toast: (toast) => {
    const entry = { ...toast, id: id() }
    set((state) => ({ toasts: [...state.toasts.slice(-2), entry] }))
    window.setTimeout(() => get().dismissToast(entry.id), toast.undoable ? 7000 : 4500)
  },
  dismissToast: (toastId) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== toastId) })),
  pushAlert: (alert) => set((state) => (
    state.alerts.some((item) => item.key === alert.key) ? state : { alerts: [...state.alerts, { ...alert, id: id() }] }
  )),
  dismissAlert: (alertId) => set((state) => ({ alerts: state.alerts.filter((alert) => alert.id !== alertId) })),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setQuickAddOpen: (quickAddOpen) => set({ quickAddOpen }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  setCelebrating: (celebrating) => set({ celebrating }),
}))

/** Shows a confirmation dialog and resolves with the choice. */
export function confirmAction(options: { title: string; message: string; confirmLabel?: string; tone?: 'danger' | 'default' }): Promise<boolean> {
  return new Promise((resolve) => {
    useAppStore.setState({
      confirmRequest: {
        title: options.title,
        message: options.message,
        confirmLabel: options.confirmLabel ?? 'Delete',
        tone: options.tone ?? 'danger',
        resolve: (value) => {
          useAppStore.setState({ confirmRequest: null })
          resolve(value)
        },
      },
    })
  })
}

/** Records an undo step and shows a toast offering it. */
export function withUndo(message: string, run: UndoEntry['run']): void {
  const state = useAppStore.getState()
  state.pushUndo(message, run)
  state.toast({ message, undoable: true })
}

export async function undoLast(): Promise<void> {
  const entry = useAppStore.getState().popUndo()
  if (!entry) {
    useAppStore.getState().toast({ message: 'Nothing to undo' })
    return
  }
  await entry.run()
  useAppStore.getState().toast({ message: `Undone: ${entry.label}` })
}
