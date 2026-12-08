import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Menu, Monitor, Moon, Plus, Search, Sun, Timer } from 'lucide-react'
import { NAV_ITEMS } from './nav'
import { useAppStore, undoLast } from '../store/appStore'
import { useFocusStore } from '../store/focusStore'
import { updateSettings } from '../db/actions'
import { formatClock, getElapsedSeconds, getRemainingSeconds } from '../lib/focusTimer'
import { useNow } from '../hooks/useData'
import { AlertsHost, ConfirmHost, Toasts } from './Feedback'
import { BackgroundEngines } from './BackgroundEngines'
import { QuickAddSheet } from './QuickAddSheet'
import { Celebration } from './Celebration'
import { CommandPalette, ShortcutsDialog } from './CommandPalette'
import { Modal } from './Modal'

const MOBILE_MAIN = ['/', '/routine', '/habits', '/todos']

function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
}

export function AppLayout() {
  const settings = useAppStore((state) => state.settings)
  const setPaletteOpen = useAppStore((state) => state.setPaletteOpen)
  const setQuickAddOpen = useAppStore((state) => state.setQuickAddOpen)
  const setShortcutsOpen = useAppStore((state) => state.setShortcutsOpen)
  const navigate = useNavigate()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const pendingG = useRef(0)
  const mainRef = useRef<HTMLElement>(null)

  // Move focus to the page on navigation, for keyboard and screen reader users.
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen(!useAppStore.getState().paletteOpen)
        return
      }
      if (document.querySelector('[role="dialog"]') || isTyping(event.target)) return
      if (mod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault()
        void undoLast()
        return
      }
      if (mod || event.altKey) return
      if (event.key === '/') {
        event.preventDefault()
        setPaletteOpen(true)
      } else if (event.key === '?') {
        event.preventDefault()
        setShortcutsOpen(true)
      } else if (event.key === 'n' || event.key === 'N') {
        if (event.target instanceof Element && event.target.closest('[aria-roledescription="schedule block"]')) return
        event.preventDefault()
        setQuickAddOpen(true)
      } else if (event.key === 'g') {
        pendingG.current = Date.now()
      } else if (Date.now() - pendingG.current < 1200) {
        const item = NAV_ITEMS.find((nav) => nav.key === event.key.toLowerCase())
        pendingG.current = 0
        if (item) {
          event.preventDefault()
          navigate(item.to)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, setPaletteOpen, setQuickAddOpen, setShortcutsOpen])

  const themeOrder = ['light', 'dark', 'system'] as const
  const nextTheme = themeOrder[(themeOrder.indexOf(settings.theme) + 1) % themeOrder.length]
  const ThemeIcon = settings.theme === 'light' ? Sun : settings.theme === 'dark' ? Moon : Monitor

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar" aria-label="Sidebar">
        <Link to="/" className="brand" aria-label="DayBloom, go to Today">
          <BrandMark />
          <span>DayBloom</span>
        </Link>
        <button type="button" className="search-button" onClick={() => setPaletteOpen(true)} aria-keyshortcuts="Control+K">
          <Search size={16} aria-hidden="true" />
          <span>Search or jump</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav className="nav-list" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <FocusPill />
          <button type="button" className="theme-button" onClick={() => void updateSettings({ theme: nextTheme })} aria-label={`Theme: ${settings.theme}. Switch to ${nextTheme}`}>
            <ThemeIcon size={17} aria-hidden="true" />
            <span>{settings.theme === 'system' ? 'System theme' : settings.theme === 'dark' ? 'Dark theme' : 'Light theme'}</span>
          </button>
        </div>
      </aside>

      <main id="main" className="main-content" ref={mainRef} tabIndex={-1}>
        <div className="mobile-top">
          <Link to="/" className="brand" aria-label="DayBloom, go to Today"><BrandMark /><span>DayBloom</span></Link>
          <div className="flex items-center gap-1">
            <FocusPill compact />
            <button type="button" className="icon-button" aria-label="Search" onClick={() => setPaletteOpen(true)}><Search size={18} /></button>
            <button type="button" className="icon-button" aria-label={`Switch to ${nextTheme} theme`} onClick={() => void updateSettings({ theme: nextTheme })}><ThemeIcon size={18} /></button>
          </div>
        </div>
        <Outlet />
      </main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.filter((item) => MOBILE_MAIN.includes(item.to)).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button type="button" className={`bottom-nav-item ${!MOBILE_MAIN.includes(location.pathname) ? 'active' : ''}`} onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
          <Menu size={20} aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
      {location.pathname !== '/focus' && (
        <button type="button" className="floating-add" aria-label="Quick add" onClick={() => setQuickAddOpen(true)}>
          <Plus size={26} />
        </button>
      )}

      {moreOpen && (
        <Modal title="More" onClose={() => setMoreOpen(false)} size="sm">
          <nav className="more-grid" aria-label="More pages">
            {NAV_ITEMS.filter((item) => !MOBILE_MAIN.includes(item.to)).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className="more-item" onClick={() => setMoreOpen(false)}>
                <Icon size={20} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </Modal>
      )}

      <BackgroundEngines />
      <QuickAddSheet />
      <CommandPalette />
      <ShortcutsDialog />
      <Celebration />
      <AlertsHost />
      <ConfirmHost />
      <Toasts />
    </div>
  )
}

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="22" height="22">
        <g transform="translate(16 15)">
          {[0, 72, 144, 216, 288].map((angle) => (
            <ellipse key={angle} cx="0" cy="-6.5" rx="4.6" ry="6.6" transform={`rotate(${angle})`} fill="#FFFFFF" opacity="0.95" />
          ))}
          <circle r="3.6" fill="#FFD3BA" />
        </g>
      </svg>
    </span>
  )
}

/** Shows the running timer anywhere in the app. */
function FocusPill({ compact }: { compact?: boolean }) {
  const timer = useFocusStore((state) => state.timer)
  const location = useLocation()
  const now = useNow(1000).getTime()
  if ((!timer.running && timer.accumulatedSeconds === 0) || location.pathname === '/focus') return null
  const seconds = timer.mode === 'pomodoro' ? getRemainingSeconds(timer, now) : getElapsedSeconds(timer, now)
  return (
    <Link to="/focus" className={`focus-pill ${compact ? 'compact' : ''} ${timer.running ? 'running' : ''}`} aria-label={`Focus timer ${formatClock(seconds)}, ${timer.running ? 'running' : 'paused'}. Open focus`}>
      <Timer size={15} aria-hidden="true" />
      <span>{formatClock(seconds)}</span>
      {!compact && <small>{timer.phase === 'break' ? 'Break' : timer.target?.title ?? 'Focus'}</small>}
    </Link>
  )
}
