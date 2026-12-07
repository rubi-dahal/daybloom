import { create } from 'zustand'
import type { Settings } from '../types/models'

interface AppState {
  settings: Settings
  sidebarCollapsed: boolean
  setTheme: (theme: Settings['theme']) => void
  toggleSidebar: () => void
  setName: (name: string) => void
}

export const useAppStore = create<AppState>((set) => ({
  settings: {
    id: 'settings',
    name: 'Alex',
    wakeTime: '07:00',
    sleepTime: '23:00',
    theme: 'system',
    weekStartsOn: 0,
    motivationEnabled: true,
    nepaliDateEnabled: false,
    remindersEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
  },
  sidebarCollapsed: false,
  setTheme: (theme) => set((state) => ({ settings: { ...state.settings, theme } })),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setName: (name) => set((state) => ({ settings: { ...state.settings, name } })),
}))
