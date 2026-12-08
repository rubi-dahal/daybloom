import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { endOfMonth, format, startOfMonth } from 'date-fns'
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { db } from '../../db/database'
import { useTodayKey } from '../../hooks/useData'
import { useSuggestions } from '../../hooks/useSuggestions'
import { addDaysKey, dateRange, formatDateShort, formatDuration, fromDateKey, isDateKey, minutesToTime, formatTime, toDateKey, weekStartKey } from '../../lib/dates'
import { MIN_DAY_SAMPLES, MIN_HOUR_SAMPLES, bestAndWorst, dayStats, hourRates, moodPatterns, sleepRows, standardDeviation, timeByCategory, trackedOccurrences, weekdayRates } from '../../lib/insights'
import { dailyCompletion } from '../../lib/habits'
import { useAppStore } from '../../store/appStore'
import { PageHeader, Segmented } from '../../components/ui'
import { ChartCard, Legend, VizTooltip, useVizColors } from './ChartCard'
import { SuggestionsPanel } from './SuggestionsPanel'

type RangeKind = 'week' | 'month' | 'custom'

export function rangeFor(kind: RangeKind, offset: number, custom: { from: string; to: string }, today: string, weekStartsOn: number) {
  if (kind === 'custom') {
    const from = custom.from <= custom.to ? custom.from : custom.to
    const to = custom.from <= custom.to ? custom.to : custom.from
    return { from, to: to > today ? today : to, label: `${formatDateShort(from)} – ${formatDateShort(to)}` }
  }
  if (kind === 'week') {
    const from = addDaysKey(weekStartKey(today, weekStartsOn), offset * 7)
    const end = addDaysKey(from, 6)
    return { from, to: end > today ? today : end, label: `${formatDateShort(from)} – ${formatDateShort(end)}` }
  }
  const base = fromDateKey(today)
  const month = new Date(base.getFullYear(), base.getMonth() + offset, 1)
  const from = toDateKey(startOfMonth(month))
  const end = toDateKey(endOfMonth(month))
  return { from, to: end > today ? today : end, label: format(month, 'MMMM yyyy') }
}

const pct = (value: number) => `${Math.round(value * 100)}%`

export function InsightsPage() {
  const today = useTodayKey()
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)
  const [kind, setKind] = useState<RangeKind>('week')
  const [offset, setOffset] = useState(0)
  const [custom, setCustom] = useState({ from: addDaysKey(today, -29), to: today })
  const range = rangeFor(kind, offset, custom, today, weekStartsOn)
  const colors = useVizColors()
  const { suggestions, learning } = useSuggestions()

  const data = useLiveQuery(async () => {
    const [occurrences, checkIns, sessions, categories, habits, habitLogs] = await Promise.all([
      db.occurrences.where('date').between(range.from, range.to, true, true).toArray(),
      db.checkIns.where('date').between(range.from, range.to, true, true).toArray(),
      db.focusSessions.where('date').between(range.from, range.to, true, true).toArray(),
      db.categories.toArray(),
      db.habits.toArray(),
      db.habitLogs.where('date').between(range.from, range.to, true, true).toArray(),
    ])
    return { occurrences, checkIns, sessions, categories, habits, habitLogs }
  }, [range.from, range.to])

  const derived = useMemo(() => {
    if (!data) return null
    const stats = dayStats(data.occurrences, range.from, range.to)
    const tracked = trackedOccurrences(data.occurrences, range.from, range.to)
    const trackedDays = stats.filter((day) => day.tracked)
    const avgScore = trackedDays.length ? Math.round(trackedDays.reduce((sum, day) => sum + (day.score ?? 0), 0) / trackedDays.length) : null
    const habitDays = [...dailyCompletion(data.habits.filter((h) => !h.archived), data.habitLogs, dateRange(range.from, range.to)).values()].filter((value): value is number => value !== null)
    const sleep = sleepRows(data.checkIns, range.from, range.to)
    return {
      stats,
      trackedDays,
      avgScore,
      focusMinutes: data.sessions.reduce((sum, session) => sum + session.seconds / 60, 0),
      habitRate: habitDays.length ? habitDays.reduce((sum, value) => sum + value, 0) / habitDays.length : null,
      categories: timeByCategory(tracked, data.categories),
      weekdays: weekdayRates(tracked),
      hours: hourRates(tracked),
      sleep,
      patterns: moodPatterns(data.checkIns, stats),
    }
  }, [data, range.from, range.to])

  const trend = derived?.stats.map((day) => ({ label: format(fromDateKey(day.date), kind === 'week' ? 'EEE' : 'MMM d'), date: day.date, score: day.score })) ?? []
  const dayResult = derived ? bestAndWorst(derived.weekdays, MIN_DAY_SAMPLES) : null
  const hourResult = derived ? bestAndWorst(derived.hours, MIN_HOUR_SAMPLES) : null
  const sleepAvg = derived?.sleep.length ? derived.sleep.reduce((sum, row) => sum + row.hours, 0) / derived.sleep.length : null
  const bedtimes = derived?.sleep.map((row) => row.bedtime).filter((value): value is number => value !== null) ?? []
  const bedtimeSpread = bedtimes.length >= 3 ? Math.round(standardDeviation(bedtimes)) : null
  const typicalBed = bedtimes.length ? minutesToTime(Math.round(bedtimes.reduce((a, b) => a + b, 0) / bedtimes.length) + 18 * 60) : null
  const axisTick = { fill: colors.axis, fontSize: 12 }

  return (
    <div className="page insights-page">
      <PageHeader eyebrow="Understand your rhythm" title="Insights" actions={<Link to="/insights/review" className="soft-button">Weekly review <ArrowRight size={16} /></Link>} />

      <div className="toolbar">
        <Segmented<RangeKind> label="Range" value={kind} onChange={(value) => { setKind(value); setOffset(0) }} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'custom', label: 'Custom' }]} />
        {kind === 'custom' ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="field inline">From<input type="date" value={custom.from} max={today} onChange={(event) => isDateKey(event.target.value) && setCustom({ ...custom, from: event.target.value })} /></label>
            <label className="field inline">To<input type="date" value={custom.to} max={today} onChange={(event) => isDateKey(event.target.value) && setCustom({ ...custom, to: event.target.value })} /></label>
          </div>
        ) : (
          <div className="range-nav">
            <button type="button" className="icon-button small" aria-label={`Previous ${kind}`} onClick={() => setOffset(offset - 1)}><ChevronLeft size={16} /></button>
            <strong>{range.label}</strong>
            <button type="button" className="icon-button small" aria-label={`Next ${kind}`} disabled={offset >= 0} onClick={() => setOffset(offset + 1)}><ChevronRight size={16} /></button>
          </div>
        )}
      </div>

      {derived && (
        <>
          <div className="stat-row">
            <div className="stat-tile"><span>Average day score</span><strong>{derived.avgScore === null ? '—' : `${derived.avgScore}%`}</strong><small>{derived.trackedDays.length} of {derived.stats.length} days tracked</small></div>
            <div className="stat-tile"><span>Focus time</span><strong>{formatDuration(derived.focusMinutes)}</strong><small>{data?.sessions.length ?? 0} sessions</small></div>
            <div className="stat-tile"><span>Habits done</span><strong>{derived.habitRate === null ? '—' : pct(derived.habitRate)}</strong><small>of scheduled habits</small></div>
            <div className="stat-tile"><span>Average sleep</span><strong>{sleepAvg === null ? '—' : `${sleepAvg.toFixed(1)} h`}</strong><small>{derived.sleep.length} nights logged</small></div>
          </div>

          <div className="insights-grid">
            <ChartCard
              title="Completion trend"
              subtitle="Day score on each tracked day. Untracked days are left as gaps."
              className="span-2"
              rows={derived.stats}
              columns={[{ label: 'Date', value: (row) => formatDateShort(row.date) }, { label: 'Day score', value: (row) => (row.score === null ? 'Not tracked' : `${row.score}%`), numeric: true }]}
              empty={derived.trackedDays.length === 0 ? 'Nothing marked in this range yet. Mark blocks as done, partly or skipped on Today to see your trend.' : undefined}
            >
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={trend} margin={{ top: 16, right: 16, bottom: 0, left: -12 }}>
                  <CartesianGrid vertical={false} stroke={colors.grid} />
                  <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: colors.grid }} interval="preserveStartEnd" minTickGap={16} />
                  <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(value) => `${value}%`} tick={axisTick} tickLine={false} axisLine={false} />
                  <Tooltip content={<VizTooltip format={(value) => `${value}%`} />} cursor={{ stroke: colors.grid, strokeWidth: 1 }} />
                  <Line type="monotone" dataKey="score" name="Day score" stroke={colors.series1} strokeWidth={2} dot={{ r: 4, fill: colors.series1, stroke: colors.surface, strokeWidth: 2 }} activeDot={{ r: 6, stroke: colors.surface, strokeWidth: 2 }} connectNulls={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Time by category"
              subtitle="Time spent on tracked days: timed focus where recorded, otherwise planned time × done/partly."
              rows={derived.categories}
              columns={[{ label: 'Category', value: (row) => row.name }, { label: 'Time spent', value: (row) => formatDuration(row.actual), numeric: true }]}
              empty={derived.categories.length === 0 ? 'No tracked blocks in this range.' : undefined}
            >
              <ResponsiveContainer width="100%" height={Math.max(120, derived.categories.length * 40 + 20)}>
                <BarChart data={derived.categories} layout="vertical" margin={{ top: 4, right: 64, bottom: 4, left: 8 }} barCategoryGap={8}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={92} tick={axisTick} tickLine={false} axisLine={false} />
                  <Tooltip content={<VizTooltip format={(value) => formatDuration(value)} />} cursor={{ fill: colors.wash }} />
                  <Bar dataKey="actual" name="Time spent" fill={colors.series1} radius={[0, 4, 4, 0]} barSize={20} isAnimationActive={false}>
                    <LabelList dataKey="actual" position="right" formatter={(value: unknown) => formatDuration(Number(value))} style={{ fill: colors.text, fontSize: 12 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Planned vs actual"
              subtitle="Minutes planned compared with minutes spent, by category."
              rows={derived.categories}
              columns={[{ label: 'Category', value: (row) => row.name }, { label: 'Planned', value: (row) => formatDuration(row.planned), numeric: true }, { label: 'Actual', value: (row) => formatDuration(row.actual), numeric: true }]}
              empty={derived.categories.length === 0 ? 'No tracked blocks in this range.' : undefined}
              legend={<Legend items={[{ label: 'Planned', color: colors.series1 }, { label: 'Actual', color: colors.series2 }]} />}
            >
              <ResponsiveContainer width="100%" height={Math.max(140, derived.categories.length * 56 + 20)}>
                <BarChart data={derived.categories} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }} barGap={2} barCategoryGap={12}>
                  <CartesianGrid horizontal={false} stroke={colors.grid} />
                  <XAxis type="number" tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(value) => `${Math.round(Number(value) / 60)}h`} />
                  <YAxis type="category" dataKey="name" width={92} tick={axisTick} tickLine={false} axisLine={false} />
                  <Tooltip content={<VizTooltip format={(value) => formatDuration(value)} />} cursor={{ fill: colors.wash }} />
                  <Bar dataKey="planned" name="Planned" fill={colors.series1} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false} />
                  <Bar dataKey="actual" name="Actual" fill={colors.series2} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Sleep consistency"
              subtitle={derived.sleep.length >= 3
                ? `Typical bedtime ${typicalBed ? formatTime(typicalBed) : '—'}, varying by about ±${bedtimeSpread} min. The line marks 7 hours.`
                : 'Hours slept each night, from morning check-ins.'}
              rows={derived.sleep}
              columns={[{ label: 'Night before', value: (row) => formatDateShort(row.date) }, { label: 'Hours', value: (row) => row.hours.toFixed(1), numeric: true }]}
              empty={derived.sleep.length === 0 ? 'Log sleep and wake times in the morning check-in to see this.' : undefined}
            >
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={derived.sleep.map((row) => ({ ...row, label: format(fromDateKey(row.date), 'MMM d') }))} margin={{ top: 16, right: 12, bottom: 0, left: -16 }}>
                  <CartesianGrid vertical={false} stroke={colors.grid} />
                  <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: colors.grid }} minTickGap={12} />
                  <YAxis tick={axisTick} tickLine={false} axisLine={false} domain={[0, 'dataMax + 1']} allowDecimals={false} />
                  <Tooltip content={<VizTooltip format={(value) => `${value} h`} />} cursor={{ fill: colors.wash }} />
                  <ReferenceLine y={7} stroke={colors.axis} strokeWidth={1} />
                  <Bar dataKey="hours" name="Sleep" fill={colors.series1} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Best and hardest days"
              subtitle={dayResult && 'best' in dayResult
                ? <>Most done on <strong>{dayResult.best.label}s</strong> ({pct(dayResult.best.rate)}); hardest on <strong>{dayResult.worst.label}s</strong> ({pct(dayResult.worst.rate)}).</>
                : 'Completion rate by weekday, weighted by priority.'}
              rows={derived.weekdays.filter((row) => row.samples > 0)}
              columns={[{ label: 'Weekday', value: (row) => row.label }, { label: 'Completion', value: (row) => pct(row.rate), numeric: true }, { label: 'Tracked days', value: (row) => row.samples, numeric: true }]}
              empty={dayResult && 'needed' in dayResult ? `Needs at least ${MIN_DAY_SAMPLES} tracked days on two weekdays. About ${dayResult.needed} more tracked day${dayResult.needed === 1 ? '' : 's'} to go.` : undefined}
            >
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={derived.weekdays.filter((row) => row.samples > 0).map((row) => ({ ...row, short: row.label.slice(0, 3), value: Math.round(row.rate * 100) }))} margin={{ top: 20, right: 8, bottom: 0, left: -16 }}>
                  <CartesianGrid vertical={false} stroke={colors.grid} />
                  <XAxis dataKey="short" tick={axisTick} tickLine={false} axisLine={{ stroke: colors.grid }} />
                  <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(value) => `${value}%`} />
                  <Tooltip content={<VizTooltip format={(value) => `${value}%`} />} cursor={{ fill: colors.wash }} />
                  <Bar dataKey="value" name="Completion" fill={colors.series1} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Best and hardest hours"
              subtitle={hourResult && 'best' in hourResult
                ? <>Blocks starting around <strong>{hourResult.best.label}</strong> get done most ({pct(hourResult.best.rate)}); around <strong>{hourResult.worst.label}</strong> least ({pct(hourResult.worst.rate)}).</>
                : `Share of blocks done by start hour (hours with ${MIN_HOUR_SAMPLES}+ blocks).`}
              rows={derived.hours}
              columns={[{ label: 'Start hour', value: (row) => row.label }, { label: 'Done', value: (row) => pct(row.rate), numeric: true }, { label: 'Blocks', value: (row) => row.samples, numeric: true }]}
              empty={hourResult && 'needed' in hourResult ? `Needs ${MIN_HOUR_SAMPLES} tracked blocks in at least two different hours. About ${hourResult.needed} more to go.` : undefined}
            >
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={derived.hours.filter((row) => row.samples >= MIN_HOUR_SAMPLES).map((row) => ({ ...row, value: Math.round(row.rate * 100) }))} margin={{ top: 20, right: 8, bottom: 0, left: -16 }}>
                  <CartesianGrid vertical={false} stroke={colors.grid} />
                  <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: colors.grid }} />
                  <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(value) => `${value}%`} />
                  <Tooltip content={<VizTooltip format={(value) => `${value}%`} />} cursor={{ fill: colors.wash }} />
                  <Bar dataKey="value" name="Done" fill={colors.series1} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <section className="card span-2" aria-labelledby="patterns-title">
              <div className="card-heading-row"><h2 id="patterns-title">Mood and energy patterns</h2></div>
              <p className="muted small">How mood and energy line up with sleep and completion in this range. These are patterns in your notes, not causes.</p>
              {derived.patterns.patterns.length === 0 ? (
                <p className="hint"><Sparkles size={14} aria-hidden="true" /> Not enough check-ins yet. Each comparison needs at least 3 days on each side{derived.patterns.needed ? `: about ${derived.patterns.needed} more day${derived.patterns.needed === 1 ? '' : 's'} of check-ins` : ''}.</p>
              ) : (
                <ul className="pattern-list">
                  {derived.patterns.patterns.map((pattern) => <li key={pattern.id}><span>{pattern.text}</span><small>{pattern.detail}</small></li>)}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <SuggestionsPanel suggestions={suggestions} learning={learning} />
    </div>
  )
}
