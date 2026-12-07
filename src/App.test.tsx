import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { useAppStore } from './store/appStore'

describe('DayBloom Phase 1 shell', () => {
  beforeEach(() => {
    useAppStore.setState({
      sidebarCollapsed: false,
      settings: {
        id: 'settings',
        name: 'Alex',
        wakeTime: '07:00',
        sleepTime: '23:00',
        theme: 'light',
        weekStartsOn: 0,
        motivationEnabled: true,
        nepaliDateEnabled: false,
      },
    })
  })

  it('renders the today dashboard and primary navigation', () => {
    render(<App />)
    expect(screen.getByText(/Good morning, Alex/i)).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument()
    expect(screen.getByText('A calm day starts with a plan')).toBeInTheDocument()
  })

  it('renders a placeholder for future feature routes', () => {
    window.history.pushState({}, '', '/habits')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Habits' })).toBeInTheDocument()
  })
})
