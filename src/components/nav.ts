import { BarChart3, CalendarDays, CheckSquare, Flame, LayoutDashboard, NotebookPen, Settings, Target, Timer, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Second key after G for keyboard navigation. */
  key: string
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Today', icon: LayoutDashboard, key: 't' },
  { to: '/routine', label: 'Routine', icon: CalendarDays, key: 'r' },
  { to: '/habits', label: 'Habits', icon: Flame, key: 'h' },
  { to: '/todos', label: 'To-dos', icon: CheckSquare, key: 'd' },
  { to: '/focus', label: 'Focus', icon: Timer, key: 'f' },
  { to: '/goals', label: 'Goals', icon: Target, key: 'g' },
  { to: '/journal', label: 'Journal', icon: NotebookPen, key: 'j' },
  { to: '/insights', label: 'Insights', icon: BarChart3, key: 'i' },
  { to: '/settings', label: 'Settings', icon: Settings, key: 's' },
]
