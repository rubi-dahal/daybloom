import type { CSSProperties, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ACCENTS } from '../db/defaults'
import type { AccentName, DateKey } from '../types/models'
import { useAppStore } from '../store/appStore'
import { formatNepaliDate } from '../lib/nepaliDate'
import { formatDateLong } from '../lib/dates'

export function PageHeader({ eyebrow, title, actions, children }: { eyebrow?: ReactNode; title: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {children}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

export function EmptyState({ icon: Icon, title, children, action, compact }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={`empty-state ${compact ? 'compact' : ''}`}>
      <div className="empty-icon" aria-hidden="true"><Icon size={22} /></div>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function accentStyle(color: AccentName | undefined): CSSProperties {
  const accent = ACCENTS[color ?? 'lavender'] ?? ACCENTS.lavender
  return { '--accent': accent.fill, '--accent-strong': accent.strong } as CSSProperties
}

export function Dot({ color }: { color: AccentName | undefined }) {
  return <span className="dot" style={accentStyle(color)} aria-hidden="true" />
}

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (value: boolean) => void; label: string; description?: string }) {
  return (
    <label className="switch-row">
      <span className="switch-text">
        <span className="switch-label">{label}</span>
        {description && <span className="switch-description">{description}</span>}
      </span>
      <input type="checkbox" role="switch" className="switch-input" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
    </label>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={value === option.value ? 'selected' : ''}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Date with the optional Nepali (BS) date beside it. */
export function DateLine({ date, className }: { date: DateKey; className?: string }) {
  const showNepali = useAppStore((state) => state.settings.nepaliDateEnabled)
  const nepali = showNepali ? formatNepaliDate(date) : null
  return (
    <span className={className}>
      {formatDateLong(date)}
      {nepali && <span className="nepali-date" lang="ne-Latn"> · {nepali} BS</span>}
    </span>
  )
}

export function RatingPicker({ value, onChange, label, labels }: { value?: number; onChange: (value: number) => void; label: string; labels: string[] }) {
  return (
    <fieldset className="rating">
      <legend>{label}</legend>
      <div className="rating-options">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            className={value === n ? 'selected' : ''}
            onClick={() => onChange(n)}
          >
            <strong>{n}</strong>{' '}
            <span>{labels[n - 1]}</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function LoadingBlock({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="loading-block" role="status" aria-live="polite">
      <span className="loading-dot" /><span className="loading-dot" /><span className="loading-dot" />
      <span className="sr-only">{label}</span>
    </div>
  )
}
