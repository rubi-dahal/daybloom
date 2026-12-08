import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react'
import { db } from '../../db/database'
import { updateSettings } from '../../db/actions'
import { useAppStore } from '../../store/appStore'
import { BrandMark } from '../../components/AppLayout'
import { STARTER_TEMPLATES, itemsFromBlocks, type StarterTemplate } from '../../lib/templates'
import { durationMinutes, formatDuration, toDateKey } from '../../lib/dates'
import type { Goal, Priority, TemplateBlock } from '../../types/models'

const STEPS = ['Welcome', 'You', 'Your day', 'Goals', 'Routine']

export function OnboardingPage() {
  const settings = useAppStore((state) => state.settings)
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [name, setName] = useState(settings.name)
  const [wakeTime, setWakeTime] = useState(settings.wakeTime)
  const [sleepTime, setSleepTime] = useState(settings.sleepTime)
  const [workStart, setWorkStart] = useState(settings.workStart ?? '09:00')
  const [workEnd, setWorkEnd] = useState(settings.workEnd ?? '16:00')
  const [hasWork, setHasWork] = useState(true)
  const [goals, setGoals] = useState(['', '', ''])
  const [template, setTemplate] = useState<StarterTemplate | null>(null)
  const [blocks, setBlocks] = useState<TemplateBlock[]>([])
  const [saving, setSaving] = useState(false)

  const pickTemplate = (next: StarterTemplate) => {
    setTemplate(next)
    setBlocks(next.build({ wakeTime, sleepTime, workStart: hasWork ? workStart : undefined, workEnd: hasWork ? workEnd : undefined }))
  }

  const updateBlock = (index: number, patch: Partial<TemplateBlock>) => setBlocks(blocks.map((block, i) => (i === index ? { ...block, ...patch } : block)))

  const finish = async (skipped: boolean) => {
    setSaving(true)
    await updateSettings({
      name: name.trim(),
      wakeTime,
      sleepTime,
      workStart: hasWork ? workStart : undefined,
      workEnd: hasWork ? workEnd : undefined,
      onboarded: true,
    })
    if (!skipped) {
      const now = Date.now()
      const goalRecords: Goal[] = goals.map((title) => title.trim()).filter(Boolean).map((title) => ({
        id: crypto.randomUUID(), title, weeklyTargetHours: 3, milestones: [], color: 'lavender', createdAt: now,
      }))
      if (goalRecords.length) await db.goals.bulkPut(goalRecords)
      if (template && blocks.length) {
        const categories = await db.categories.toArray()
        const dayTypes = await db.dayTypes.toArray()
        const dayTypeId = template.dayTypeId && dayTypes.some((type) => type.id === template.dayTypeId) ? template.dayTypeId : null
        await db.routineItems.bulkPut(itemsFromBlocks(blocks, { categories, dayTypeId, startDate: toDateKey() }))
      }
    }
    navigate('/', { replace: true })
  }

  const next = () => setStep((value) => Math.min(STEPS.length - 1, value + 1))
  const back = () => setStep((value) => Math.max(0, value - 1))

  return (
    <main className="onboarding">
      <div className="onboarding-card card">
        <div className="onboarding-top">
          <span className="brand"><BrandMark /><span>DayBloom</span></span>
          <button type="button" className="text-button" onClick={() => void finish(true)} disabled={saving}>Skip setup</button>
        </div>
        <ol className="stepper" aria-label="Setup steps">
          {STEPS.map((label, index) => (
            <li key={label} className={index === step ? 'current' : index < step ? 'done' : ''} aria-current={index === step ? 'step' : undefined}>
              <span className="sr-only">{label}{index < step ? ' (done)' : ''}</span>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <section className="onboarding-step">
            <h1>A calmer way to plan your day</h1>
            <p className="muted">Enter your routine, follow it, and see what helps. Everything stays on this device. Setup takes about a minute, and you can change anything later.</p>
            <ul className="onboarding-points">
              <li><Check size={16} aria-hidden="true" /> A timeline that shows what’s now and what’s next</li>
              <li><Check size={16} aria-hidden="true" /> Habits, to-dos, focus timer and a gentle journal</li>
              <li><Check size={16} aria-hidden="true" /> Insights and suggestions, worked out on your device</li>
            </ul>
          </section>
        )}

        {step === 1 && (
          <section className="onboarding-step">
            <h1>What should we call you?</h1>
            <label className="field">Name (optional)<input data-autofocus autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder="Your name" /></label>
          </section>
        )}

        {step === 2 && (
          <section className="onboarding-step">
            <h1>Shape of your day</h1>
            <div className="form-grid">
              <label className="field">Usually wake at<input type="time" value={wakeTime} onChange={(event) => event.target.value && setWakeTime(event.target.value)} /></label>
              <label className="field">Usually sleep at<input type="time" value={sleepTime} onChange={(event) => event.target.value && setSleepTime(event.target.value)} /></label>
            </div>
            <label className="checkbox-row mt-2"><input type="checkbox" checked={hasWork} onChange={(event) => setHasWork(event.target.checked)} /> I have college or work hours</label>
            {hasWork && (
              <div className="form-grid">
                <label className="field">College or work from<input type="time" value={workStart} onChange={(event) => event.target.value && setWorkStart(event.target.value)} /></label>
                <label className="field">Until<input type="time" value={workEnd} onChange={(event) => event.target.value && setWorkEnd(event.target.value)} /></label>
              </div>
            )}
            <p className="hint small">About {formatDuration(durationMinutes(sleepTime, wakeTime))} of sleep.</p>
          </section>
        )}

        {step === 3 && (
          <section className="onboarding-step">
            <h1>Your top 3 goals</h1>
            <p className="muted small">Optional. Each becomes a goal with a 3-hour weekly target you can change later.</p>
            {goals.map((goal, index) => (
              <label key={index} className="field compact">
                <span className="sr-only">Goal {index + 1}</span>
                <input value={goal} onChange={(event) => setGoals(goals.map((g, i) => (i === index ? event.target.value : g)))} placeholder={['Do well in exams', 'Learn to code', 'Exercise more'][index]} maxLength={80} />
              </label>
            ))}
          </section>
        )}

        {step === 4 && (
          <section className="onboarding-step">
            <h1>Pick a starting routine</h1>
            <div className="template-grid">
              {STARTER_TEMPLATES.map((option) => (
                <button key={option.id} type="button" aria-pressed={template?.id === option.id} className={`template-card ${template?.id === option.id ? 'selected' : ''}`} onClick={() => pickTemplate(option)}>
                  <strong>{option.name}</strong>
                  <span>{option.description}</span>
                </button>
              ))}
            </div>
            {template && template.id !== 'blank' && (
              <div className="template-editor">
                <p className="hint small">Preview and edit before saving. These become daily blocks{template.dayTypeId ? ` for ${template.name === 'Weekend' ? 'Holiday' : template.name === 'Exam week' ? 'Exam' : 'College'} days` : ''}.</p>
                <ul>
                  {blocks.map((block, index) => (
                    <li key={index} className="template-row">
                      <input aria-label="Block title" value={block.title} onChange={(event) => updateBlock(index, { title: event.target.value })} />
                      <input aria-label={`${block.title} start`} type="time" step={300} value={block.startTime} onChange={(event) => event.target.value && updateBlock(index, { startTime: event.target.value })} />
                      <input aria-label={`${block.title} end`} type="time" step={300} value={block.endTime} onChange={(event) => event.target.value && updateBlock(index, { endTime: event.target.value })} />
                      <select aria-label={`${block.title} priority`} value={block.priority} onChange={(event) => updateBlock(index, { priority: event.target.value as Priority })}>
                        <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
                      </select>
                      <button type="button" className="row-icon" aria-label={`Remove ${block.title}`} onClick={() => setBlocks(blocks.filter((_, i) => i !== index))}><X size={15} /></button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="text-button" onClick={() => setBlocks([...blocks, { title: 'New block', categoryName: 'Personal', startTime: '18:00', endTime: '18:30', priority: 'medium' }])}><Plus size={15} /> Add block</button>
              </div>
            )}
            {template?.id === 'blank' && <p className="muted small">You’ll start with an empty routine. Add blocks from the Routine page.</p>}
          </section>
        )}

        <div className="onboarding-actions">
          {step > 0 ? <button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button> : <span />}
          {step < STEPS.length - 1 ? (
            <button type="button" className="primary-button" onClick={next}>{step === 0 ? 'Get started' : 'Next'} <ArrowRight size={16} /></button>
          ) : (
            <button type="button" className="primary-button" onClick={() => void finish(false)} disabled={saving || !template}>
              {template ? 'Save and start' : 'Choose a routine'} <Check size={16} />
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
