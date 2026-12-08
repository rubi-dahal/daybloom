import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, CalendarDays, CheckSquare, CornerDownLeft, Download, Flame, Keyboard, LayoutDashboard, NotebookPen, Palette, Plus, RotateCcw, Search, Target, Timer, type LucideIcon } from 'lucide-react'
import { db } from '../db/database'
import { updateSettings } from '../db/actions'
import { searchAll, normalize, type SearchResult } from '../lib/search'
import { pauseTimer, startTimer } from '../lib/focusTimer'
import { undoLast, useAppStore } from '../store/appStore'
import { useFocusStore } from '../store/focusStore'
import { exportJson } from '../features/settings/DataSection'
import { Modal } from './Modal'
import { NAV_ITEMS } from './nav'

interface Command {
  id: string
  label: string
  group: string
  icon: LucideIcon
  hint?: string
  keywords?: string
  run: () => void
}

const KIND_ICON: Record<SearchResult['kind'], LucideIcon> = {
  task: CalendarDays, block: LayoutDashboard, todo: CheckSquare, journal: NotebookPen, habit: Flame, goal: Target,
}
const KIND_LABEL: Record<SearchResult['kind'], string> = {
  task: 'Routine', block: 'Day block', todo: 'To-do', journal: 'Journal', habit: 'Habit', goal: 'Goal',
}

export function CommandPalette() {
  const open = useAppStore((state) => state.paletteOpen)
  if (!open) return null
  return <PaletteDialog />
}

function PaletteDialog() {
  const setOpen = useAppStore((state) => state.setPaletteOpen)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const previousFocus = useRef<HTMLElement | null>(document.activeElement as HTMLElement | null)

  const data = useLiveQuery(async () => {
    const [routineItems, occurrences, todos, checkIns, habits, goals] = await Promise.all([
      db.routineItems.toArray(), db.occurrences.toArray(), db.todos.toArray(), db.checkIns.toArray(), db.habits.toArray(), db.goals.toArray(),
    ])
    return { routineItems, occurrences, todos, checkIns, habits, goals }
  }, [])

  const close = () => {
    setOpen(false)
    previousFocus.current?.focus?.()
  }
  const go = (to: string) => () => navigate(to)

  const commands: Command[] = useMemo(() => {
    const settings = useAppStore.getState().settings
    const timer = useFocusStore.getState().timer
    return [
      ...NAV_ITEMS.map((item) => ({ id: `nav:${item.to}`, label: `Go to ${item.label}`, group: 'Pages', icon: item.icon, hint: `G then ${item.key.toUpperCase()}`, run: go(item.to) })),
      { id: 'review', label: 'Open weekly review', group: 'Pages', icon: NotebookPen, keywords: 'week review wins misses', run: go('/insights/review') },
      { id: 'add-todo', label: 'Quick add a to-do', group: 'Actions', icon: Plus, hint: 'N', keywords: 'new task', run: () => useAppStore.getState().setQuickAddOpen(true) },
      { id: 'add-block', label: 'New routine block', group: 'Actions', icon: CalendarDays, keywords: 'create add', run: go('/routine?new=1') },
      { id: 'add-habit', label: 'New habit', group: 'Actions', icon: Flame, keywords: 'create add', run: go('/habits?new=1') },
      { id: 'add-goal', label: 'New goal', group: 'Actions', icon: Target, keywords: 'create add exam', run: go('/goals?new=1') },
      { id: 'focus', label: timer.running ? 'Pause focus timer' : 'Start focus timer', group: 'Actions', icon: Timer, keywords: 'pomodoro timer', run: () => { useFocusStore.getState().setTimer((t) => (t.running ? pauseTimer(t) : startTimer(t))); navigate('/focus') } },
      { id: 'checkin', label: 'Daily check-in', group: 'Actions', icon: NotebookPen, keywords: 'morning night mood journal', run: go('/journal') },
      { id: 'undo', label: 'Undo last action', group: 'Actions', icon: RotateCcw, hint: 'Ctrl Z', run: () => void undoLast() },
      { id: 'theme', label: `Theme: switch to ${settings.theme === 'dark' ? 'light' : 'dark'}`, group: 'Actions', icon: Palette, keywords: 'dark light mode', run: () => void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' }) },
      { id: 'theme-system', label: 'Theme: follow system', group: 'Actions', icon: Palette, keywords: 'dark light mode auto', run: () => void updateSettings({ theme: 'system' }) },
      { id: 'export', label: 'Export backup (JSON)', group: 'Actions', icon: Download, keywords: 'backup save download', run: () => void exportJson() },
      { id: 'shortcuts', label: 'Keyboard shortcuts', group: 'Help', icon: Keyboard, hint: '?', run: () => useAppStore.getState().setShortcutsOpen(true) },
    ]
    // Commands are rebuilt each time the palette opens.
  }, [])

  const q = normalize(query.trim())
  const matchedCommands = q ? commands.filter((command) => normalize(`${command.label} ${command.keywords ?? ''}`).includes(q)) : commands.filter((command) => command.group !== 'Pages' || ['nav:/', 'nav:/todos', 'nav:/insights'].includes(command.id))
  const results = data ? searchAll(query, data, 12) : []
  const options: Array<{ id: string; label: string; detail?: string; group: string; icon: LucideIcon; hint?: string; run: () => void }> = [
    ...results.map((result) => ({ id: result.id, label: result.title, detail: `${KIND_LABEL[result.kind]} · ${result.detail}`, group: 'Search results', icon: KIND_ICON[result.kind], run: go(result.href) })),
    ...matchedCommands,
  ]

  useEffect(() => { inputRef.current?.focus() }, [])

  const run = (index: number) => {
    const option = options[index]
    if (!option) return
    setOpen(false)
    option.run()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => Math.min(options.length - 1, value + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => Math.max(0, value - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      run(active)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'Tab') {
      event.preventDefault()
    }
  }

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, listId])

  let lastGroup = ''
  return createPortal(
    <div className="modal-backdrop palette-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onKeyDown}>
        <div className="palette-input">
          <Search size={18} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActive(0) }}
            placeholder="Search tasks, to-dos, journal… or type a command"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            aria-label="Search or run a command"
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="palette-list" id={listId} role="listbox" aria-label="Results">
          {options.length === 0 && <li className="palette-empty" role="presentation">{query.trim().length < 2 ? 'Type at least two letters to search.' : `Nothing found for “${query}”.`}</li>}
          {options.map((option, index) => {
            const header = option.group !== lastGroup ? option.group : null
            lastGroup = option.group
            const Icon = option.icon
            return (
              <li key={option.id} role="presentation">
                {header && <div className="palette-group" role="presentation">{header}</div>}
                <div
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className={`palette-option ${index === active ? 'active' : ''}`}
                  onMouseMove={() => setActive(index)}
                  onClick={() => run(index)}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span className="palette-text">
                    <span>{option.label}</span>
                    {option.detail && <small>{option.detail}</small>}
                  </span>
                  {option.hint ? <kbd>{option.hint}</kbd> : index === active ? <CornerDownLeft size={14} aria-hidden="true" /> : <ArrowRight size={14} className="opacity-0" aria-hidden="true" />}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>,
    document.body,
  )
}

const SHORTCUTS: Array<[string, string]> = [
  ['Ctrl / ⌘ + K', 'Command palette and search'],
  ['/', 'Search'],
  ['N', 'Quick add a to-do'],
  ['Ctrl / ⌘ + Z', 'Undo the last action'],
  ['G then T, R, H, D, F, G, J, I, S', 'Go to Today, Routine, Habits, To-dos, Focus, Goals, Journal, Insights, Settings'],
  ['?', 'This list'],
  ['On a timeline block: ↑ ↓', 'Move by 5 minutes (Shift: 30)'],
  ['On a timeline block: Alt + ↑ ↓', 'Make shorter or longer'],
  ['On a timeline block: D / P / S', 'Mark done, partly or skipped'],
  ['On a timeline block: Enter', 'Open details'],
  ['Focus page: Space / F', 'Start or pause / full screen'],
  ['Esc', 'Close a dialog'],
]

export function ShortcutsDialog() {
  const open = useAppStore((state) => state.shortcutsOpen)
  const setOpen = useAppStore((state) => state.setShortcutsOpen)
  if (!open) return null
  return (
    <Modal title="Keyboard shortcuts" onClose={() => setOpen(false)}>
      <dl className="shortcut-list">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{label}</dd></div>
        ))}
      </dl>
    </Modal>
  )
}
