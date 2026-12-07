import { NavLink, Outlet } from 'react-router-dom'
import { CalendarDays, CheckSquare, Clock3, Flame, LayoutDashboard, Moon, Sun, Target } from 'lucide-react'
import { useAppStore } from '../store/appStore'

const navItems = [
  { to: '/', label: 'Today', icon: LayoutDashboard },
  { to: '/routine', label: 'Routine', icon: CalendarDays },
  { to: '/habits', label: 'Habits', icon: Flame },
  { to: '/todos', label: 'To-dos', icon: CheckSquare },
  { to: '/focus', label: 'Focus', icon: Clock3 },
  { to: '/goals', label: 'Goals', icon: Target },
]

export function AppLayout() {
  const { settings, setTheme } = useAppStore()
  const nextTheme = settings.theme === 'dark' ? 'light' : 'dark'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">D</div>
          <span>DayBloom</span>
        </div>
        <nav className="nav-list" aria-label="Primary navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon size={20} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <button className="theme-button" type="button" onClick={() => setTheme(nextTheme)} aria-label={`Switch to ${nextTheme} theme`}>
          {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          <span>{settings.theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>
      </aside>

      <main className="main-content">
        <Outlet />
      </main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 5).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
            <Icon size={20} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <button className="floating-add" type="button" aria-label="Add new item">
        <span>+</span>
      </button>
    </div>
  )
}
