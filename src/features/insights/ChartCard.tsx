import { useState, type ReactNode } from 'react'
import { BarChart3, Table2 } from 'lucide-react'
import { useAppStore } from '../../store/appStore'

/** Chart colours validated for colour-blind separation and 3:1 contrast in each theme. */
export function useVizColors() {
  const theme = useAppStore((state) => state.settings.theme)
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  return dark
    ? { series1: '#9887ef', series2: '#00a888', grid: '#3a3648', axis: '#b3adc4', text: '#edeaf7', surface: '#272433', wash: 'rgba(152,135,239,0.14)' }
    : { series1: '#6a4ce2', series2: '#00957a', grid: '#ebe7f2', axis: '#6b6580', text: '#2e2a3b', surface: '#ffffff', wash: 'rgba(106,76,226,0.10)' }
}

export interface TableColumn<T> {
  label: string
  value: (row: T) => ReactNode
  numeric?: boolean
}

/** Every chart can switch to a plain table with the same numbers. */
export function ChartCard<T>({ title, subtitle, children, rows, columns, empty, legend, className = '' }: {
  title: string
  subtitle?: ReactNode
  children: ReactNode
  rows: T[]
  columns: Array<TableColumn<T>>
  empty?: ReactNode
  legend?: ReactNode
  className?: string
}) {
  const [asTable, setAsTable] = useState(false)
  const id = title.toLowerCase().replace(/[^a-z]+/g, '-')
  return (
    <section className={`card chart-card ${className}`} aria-labelledby={`${id}-title`}>
      <div className="chart-head">
        <div className="min-w-0">
          <h2 id={`${id}-title`}>{title}</h2>
          {subtitle && <p className="muted small">{subtitle}</p>}
        </div>
        {!empty && (
          <button type="button" className="row-icon" aria-pressed={asTable} aria-label={asTable ? `Show ${title} as a chart` : `Show ${title} as a table`} title={asTable ? 'Chart view' : 'Table view'} onClick={() => setAsTable(!asTable)}>
            {asTable ? <BarChart3 size={16} /> : <Table2 size={16} />}
          </button>
        )}
      </div>
      {empty ? <div className="chart-empty">{empty}</div> : asTable ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr>{columns.map((column) => <th key={column.label} scope="col" className={column.numeric ? 'num' : ''}>{column.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>{columns.map((column) => <td key={column.label} className={column.numeric ? 'num' : ''}>{column.value(row)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {legend}
          <div className="chart-body">{children}</div>
        </>
      )}
    </section>
  )
}

export function Legend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <ul className="chart-legend">
      {items.map((item) => <li key={item.label}><span className="legend-swatch" style={{ background: item.color }} aria-hidden="true" />{item.label}</li>)}
    </ul>
  )
}

interface TooltipPayload { name?: string; value?: number | string; color?: string; payload?: Record<string, unknown> }

/** Tooltip in the app's own text colours; series colour only on the swatch. */
export function VizTooltip({ active, payload, label, format }: { active?: boolean; payload?: TooltipPayload[]; label?: string | number; format?: (value: number, name: string) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="viz-tooltip">
      {label !== undefined && <strong>{label}</strong>}
      {payload.map((entry) => (
        <div key={entry.name} className="viz-tooltip-row">
          <span className="legend-swatch" style={{ background: entry.color }} aria-hidden="true" />
          <span>{entry.name}</span>
          <b>{typeof entry.value === 'number' ? (format ? format(entry.value, entry.name ?? '') : entry.value) : entry.value}</b>
        </div>
      ))}
    </div>
  )
}
