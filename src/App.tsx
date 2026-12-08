import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AppLayout } from './components/AppLayout'
import { LoadingBlock } from './components/ui'
import { loadSettings } from './db/actions'
import { useAppStore } from './store/appStore'
import { TodayPage } from './features/dashboard/TodayPage'

// Pages other than Today load on demand to keep the first load small.
const RoutinePage = lazy(() => import('./features/routine/RoutinePage').then((m) => ({ default: m.RoutinePage })))
const HabitsPage = lazy(() => import('./features/habits/HabitsPage').then((m) => ({ default: m.HabitsPage })))
const TodosPage = lazy(() => import('./features/todos/TodosPage').then((m) => ({ default: m.TodosPage })))
const FocusPage = lazy(() => import('./features/focus/FocusPage').then((m) => ({ default: m.FocusPage })))
const GoalsPage = lazy(() => import('./features/goals/GoalsPage').then((m) => ({ default: m.GoalsPage })))
const JournalPage = lazy(() => import('./features/checkins/JournalPage').then((m) => ({ default: m.JournalPage })))
const InsightsPage = lazy(() => import('./features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })))
const ReviewPage = lazy(() => import('./features/insights/ReviewPage').then((m) => ({ default: m.ReviewPage })))
const SettingsPage = lazy(() => import('./features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const OnboardingPage = lazy(() => import('./features/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })))

function useThemeEffect() {
  const theme = useAppStore((state) => state.settings.theme)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.theme = resolved
      try { localStorage.setItem('daybloom-theme', theme) } catch { /* storage may be blocked */ }
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#1C1A26' : '#FBF9FF')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

/** Loads saved settings before the first render of the app. */
export async function bootstrap(): Promise<void> {
  try {
    if (!('indexedDB' in window)) throw new Error('no-indexeddb')
    const settings = await loadSettings()
    useAppStore.setState({ settings, ready: true, loadError: null })
  } catch (error) {
    console.warn('DayBloom could not open its local database', error)
    useAppStore.setState({ ready: true, loadError: 'DayBloom could not open its storage in this browser. Private browsing or blocked site data can cause this. Allow site data for this page and reload.' })
  }
}

function PageFallback() {
  return <div className="page"><LoadingBlock label="Loading page" /></div>
}

function App() {
  const ready = useAppStore((state) => state.ready)
  const loadError = useAppStore((state) => state.loadError)
  const onboarded = useAppStore((state) => state.settings.onboarded)
  useThemeEffect()

  useEffect(() => {
    if (!useAppStore.getState().ready) void bootstrap()
  }, [])

  if (!ready) return <div className="boot"><LoadingBlock label="Opening DayBloom" /></div>
  if (loadError) {
    return (
      <main className="boot boot-error">
        <h1>Storage is unavailable</h1>
        <p>{loadError}</p>
        <button type="button" className="primary-button" onClick={() => window.location.reload()}>Reload</button>
      </main>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="welcome" element={<OnboardingPage />} />
            <Route element={onboarded ? <AppLayout /> : <Navigate to="/welcome" replace />}>
              <Route index element={<TodayPage />} />
              <Route path="routine" element={<RoutinePage />} />
              <Route path="habits" element={<HabitsPage />} />
              <Route path="todos" element={<TodosPage />} />
              <Route path="focus" element={<FocusPage />} />
              <Route path="goals" element={<GoalsPage />} />
              <Route path="journal" element={<JournalPage />} />
              <Route path="checkins" element={<Navigate to="/journal" replace />} />
              <Route path="insights" element={<InsightsPage />} />
              <Route path="insights/review" element={<ReviewPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  )
}

export default App
