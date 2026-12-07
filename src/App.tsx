import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { TodayPage } from './features/dashboard/TodayPage'
import { db } from './db/database'
import { useAppStore } from './store/appStore'
import { RoutinePage } from './features/routine/RoutinePage'
import { HabitsPage } from './features/habits/HabitsPage'
import { TodosPage } from './features/todos/TodosPage'
import { FocusPage } from './features/focus/FocusPage'

function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="page">
      <header className="page-header"><div><p className="eyebrow">DayBloom</p><h1>{title}</h1></div></header>
      <section className="card empty-state">
        <h2>Coming in the next phase</h2>
        <p className="muted">This space is ready and will be filled as the app grows.</p>
      </section>
    </div>
  )
}

function App() {
  const settings = useAppStore((state) => state.settings)

  useEffect(() => {
    if (!('indexedDB' in window)) return
    let active = true
    void db.settings.get('settings').then((saved) => {
      if (active && saved) useAppStore.setState({ settings: saved })
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const resolved = settings.theme === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : settings.theme
    document.documentElement.dataset.theme = resolved
    if ('indexedDB' in window) void db.settings.put(settings)
  }, [settings])

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<TodayPage />} />
          <Route path="routine" element={<RoutinePage />} />
          <Route path="habits" element={<HabitsPage />} />
          <Route path="todos" element={<TodosPage />} />
          <Route path="focus" element={<FocusPage />} />
          <Route path="goals" element={<PlaceholderPage title="Goals & exams" />} />
          <Route path="*" element={<TodayPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
