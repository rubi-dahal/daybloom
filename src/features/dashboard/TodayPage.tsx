import { format } from 'date-fns'
import { ArrowRight, Check, Clock3, Leaf, MoreHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useAppStore } from '../../store/appStore'

export function TodayPage() {
  const { settings } = useAppStore()
  const [today] = useState(() => new Date())

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Good morning, {settings.name}</p>
          <h1>{format(today, 'EEEE, MMMM d')}</h1>
        </div>
        <button className="icon-button" type="button" aria-label="More options"><MoreHorizontal size={20} /></button>
      </header>

      <section className="dashboard-grid" aria-label="Today overview">
        <article className="now-card card">
          <div className="card-heading">
            <span className="status-dot" />
            <span>Up now</span>
          </div>
          <h2>Your next plan starts here</h2>
          <p className="muted">Add a routine to see your live current block.</p>
          <button className="primary-button" type="button">Build my routine <ArrowRight size={17} /></button>
        </article>

        <article className="score-card card">
          <div className="score-ring">
            <Leaf size={24} />
            <strong>No score yet</strong>
          </div>
          <p>Today's progress</p>
        </article>

        <article className="timeline-card card">
          <div className="card-heading-row">
            <h2>Today</h2>
            <button className="text-button" type="button">Edit</button>
          </div>
          <div className="empty-state">
            <div className="empty-icon"><Clock3 size={22} /></div>
            <h3>A calm day starts with a plan</h3>
            <p>Create your first routine block and DayBloom will arrange the rest around it.</p>
            <button className="soft-button" type="button"><Check size={16} /> Add first block</button>
          </div>
        </article>

        <aside className="side-stack">
          <article className="card compact-card">
            <h2>Top priorities</h2>
            <p className="muted">Choose the three things that matter most.</p>
            <button className="text-button" type="button">Set priorities</button>
          </article>
          <article className="card compact-card">
            <h2>Daily habits</h2>
            <p className="muted">No habits yet.</p>
          </article>
        </aside>
      </section>
    </div>
  )
}
