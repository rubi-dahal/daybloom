import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'
import { db } from './db/database'
import { useAppStore } from './store/appStore'

describe('DayBloom app', () => {
  it('opens onboarding on first visit, then the Today dashboard after skipping', async () => {
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'A calmer way to plan your day' }, { timeout: 5000 })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Skip setup' }))
    expect(await screen.findByRole('navigation', { name: 'Primary navigation' }, { timeout: 5000 })).toBeInTheDocument()
    expect(useAppStore.getState().settings.onboarded).toBe(true)
    expect((await db.settings.get('settings'))?.onboarded).toBe(true)
  })
})
