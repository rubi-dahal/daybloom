import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Award, Lock } from 'lucide-react'
import { db } from '../../db/database'
import { useTodayKey } from '../../hooks/useData'
import { computeMotivation, DAYS_PER_FLOWER, POINTS_PER_LEVEL, type MotivationState } from '../../lib/motivation'
import { useAppStore } from '../../store/appStore'
import { Modal } from '../../components/Modal'

const PETAL_COLORS = ['#C9B8FF', '#FFC8DD', '#FFD3BA', '#BDE0FE', '#BFEBD6']

function Flower({ x, stage, color }: { x: number; stage: number; color: string }) {
  // stage 0 seed · 1 sprout · 2 leaves · 3 bud · 4 bloom
  const stemTop = 64 - [4, 14, 22, 30, 36][stage]
  return (
    <g transform={`translate(${x} 0)`}>
      {stage === 0 && <ellipse cx="0" cy="66" rx="4" ry="2.5" fill="#B9A58C" />}
      {stage >= 1 && <path d={`M0 68 L0 ${stemTop}`} stroke="#6FAE8C" strokeWidth="2.5" strokeLinecap="round" />}
      {stage >= 2 && (
        <>
          <ellipse cx="-6" cy="58" rx="6" ry="3" fill="#8CCFAE" transform="rotate(-25 -6 58)" />
          <ellipse cx="6" cy="52" rx="6" ry="3" fill="#8CCFAE" transform="rotate(25 6 52)" />
        </>
      )}
      {stage === 3 && <ellipse cx="0" cy={stemTop - 3} rx="4.5" ry="6" fill={color} />}
      {stage === 4 && (
        <g transform={`translate(0 ${stemTop - 6})`}>
          {[0, 72, 144, 216, 288].map((angle) => <ellipse key={angle} cx="0" cy="-6" rx="4.6" ry="6.4" fill={color} transform={`rotate(${angle})`} />)}
          <circle r="3.4" fill="#FFE7A8" />
        </g>
      )}
    </g>
  )
}

export function Garden({ state }: { state: MotivationState }) {
  const shown = Math.min(state.flowers, 9)
  const width = Math.max(120, (shown + 1) * 26 + 16)
  return (
    <svg className="garden" viewBox={`0 0 ${width} 76`} role="img" aria-label={`Garden with ${state.flowers} flower${state.flowers === 1 ? '' : 's'} and one growing plant at stage ${state.growing + 1} of ${DAYS_PER_FLOWER}.`}>
      <rect x="0" y="66" width={width} height="10" rx="5" className="garden-soil" />
      {Array.from({ length: shown }, (_, index) => <Flower key={index} x={18 + index * 26} stage={4} color={PETAL_COLORS[index % PETAL_COLORS.length]} />)}
      <Flower x={18 + shown * 26} stage={state.growing} color={PETAL_COLORS[shown % PETAL_COLORS.length]} />
    </svg>
  )
}

export function useMotivation(): MotivationState | undefined {
  const today = useTodayKey()
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)
  return useLiveQuery(async () => {
    const [occurrences, habits, habitLogs, todos, sessions, checkIns, items] = await Promise.all([
      db.occurrences.toArray(), db.habits.toArray(), db.habitLogs.toArray(), db.todos.toArray(), db.focusSessions.toArray(), db.checkIns.toArray(), db.routineItems.toArray(),
    ])
    return computeMotivation({ today, occurrences, habits, habitLogs, todos, sessions, checkIns, items, weekStartsOn })
  }, [today, weekStartsOn])
}

export function GardenCard() {
  const enabled = useAppStore((state) => state.settings.motivationEnabled)
  const state = useMotivation()
  const [showBadges, setShowBadges] = useState(false)
  if (!enabled || !state) return null
  const earned = state.badges.filter((badge) => badge.earned)
  const message = state.bloomDays === 0
    ? 'Your garden starts with a single seed. Finish half your day, or all of today’s habits, to help it grow.'
    : state.resting
      ? 'Your garden is resting. It will grow again whenever you do.'
      : `${state.bloomDays} bloom day${state.bloomDays === 1 ? '' : 's'}. ${DAYS_PER_FLOWER - state.growing} more until the next flower.`
  return (
    <section className="card side-card garden-card" aria-labelledby="garden-title">
      <div className="card-heading-row">
        <h2 id="garden-title">Your garden</h2>
        <span className="count-pill">Level {state.level}</span>
      </div>
      <Garden state={state} />
      <p className="muted small">{message}</p>
      <div className="progress small-progress" role="progressbar" aria-label="Progress to next level" aria-valuemin={0} aria-valuemax={POINTS_PER_LEVEL} aria-valuenow={Math.round(state.levelProgress * POINTS_PER_LEVEL)}>
        <span style={{ width: `${Math.round(state.levelProgress * 100)}%` }} />
      </div>
      <div className="garden-foot">
        <span className="small">{state.points} points</span>
        <button type="button" className="text-button" onClick={() => setShowBadges(true)}><Award size={14} aria-hidden="true" /> {earned.length} of {state.badges.length} badges</button>
      </div>
      {showBadges && (
        <Modal title="Badges" onClose={() => setShowBadges(false)}>
          <p className="muted small">Points: done block {10}, partly {5}, habit {5}, to-do {3}, every 25 focused minutes {5}, each check-in {2}. A new level every {POINTS_PER_LEVEL} points.</p>
          <ul className="badge-grid">
            {state.badges.map((badge) => (
              <li key={badge.id} className={`badge ${badge.earned ? 'earned' : ''}`}>
                <span className="badge-icon" aria-hidden="true">{badge.earned ? <Award size={20} /> : <Lock size={18} />}</span>
                <strong>{badge.name}</strong>
                <span>{badge.description}</span>
                <span className="sr-only">{badge.earned ? 'Earned' : 'Not yet earned'}</span>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </section>
  )
}
