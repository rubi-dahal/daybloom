import type { CheckIn, Goal, Habit, Occurrence, RoutineItem, Todo } from '../types/models'
import { formatDateShort } from './dates'

export interface SearchResult {
  id: string
  kind: 'task' | 'block' | 'todo' | 'journal' | 'habit' | 'goal'
  title: string
  detail: string
  href: string
  score: number
}

export function normalize(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
}

/** Every query word must appear; titles that start with the query rank first. */
function match(query: string, title: string, extra: string[] = []): number {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (!words.length) return 0
  const titleText = normalize(title)
  const haystack = `${titleText} ${normalize(extra.join(' '))}`
  if (!words.every((word) => haystack.includes(word))) return 0
  let score = 1
  if (titleText.startsWith(words[0])) score += 3
  if (words.every((word) => titleText.includes(word))) score += 2
  return score
}

function snippet(text: string | undefined, query: string): string {
  if (!text) return ''
  const index = normalize(text).indexOf(normalize(query.split(/\s+/)[0] ?? ''))
  if (index < 0 || text.length <= 80) return text.slice(0, 80)
  const start = Math.max(0, index - 30)
  return `${start > 0 ? '…' : ''}${text.slice(start, start + 80)}…`
}

export function searchAll(query: string, data: {
  routineItems: RoutineItem[]
  occurrences: Occurrence[]
  todos: Todo[]
  checkIns: CheckIn[]
  habits: Habit[]
  goals: Goal[]
}, limit = 30): SearchResult[] {
  const q = query.trim()
  if (q.length < 2) return []
  const results: SearchResult[] = []

  for (const item of data.routineItems) {
    const score = match(q, item.title, [item.notes ?? ''])
    if (score) results.push({ id: `task:${item.id}`, kind: 'task', title: item.title, detail: `Routine · ${item.startTime}–${item.endTime}`, href: `/routine?edit=${item.id}`, score: score + 1 })
  }
  // One-off blocks and day-specific notes (routine copies are covered above).
  for (const occurrence of data.occurrences) {
    if (occurrence.routineItemId && !occurrence.notes) continue
    const score = match(q, occurrence.title, [occurrence.notes ?? ''])
    if (score) results.push({ id: `block:${occurrence.id}`, kind: 'block', title: occurrence.title, detail: `${formatDateShort(occurrence.date)} · ${occurrence.startTime}${occurrence.notes ? ` · ${snippet(occurrence.notes, q)}` : ''}`, href: `/?date=${occurrence.date}`, score })
  }
  for (const todo of data.todos) {
    const score = match(q, todo.title, [todo.tags.map((tag) => `#${tag}`).join(' '), todo.notes ?? '', ...todo.subtasks.map((subtask) => subtask.title)])
    if (score) results.push({ id: `todo:${todo.id}`, kind: 'todo', title: todo.title, detail: `To-do · ${formatDateShort(todo.date)}${todo.completed ? ' · done' : ''}`, href: '/todos', score: score + (todo.completed ? 0 : 1) })
  }
  for (const checkIn of data.checkIns) {
    const texts = [checkIn.wentWell ?? '', checkIn.changeTomorrow ?? '', ...checkIn.priorities.map((p) => p.text)]
    const score = match(q, texts.join(' '))
    if (score) {
      const hit = texts.find((text) => normalize(text).includes(normalize(q.split(/\s+/)[0]))) ?? texts[0]
      results.push({ id: `journal:${checkIn.id}`, kind: 'journal', title: `Journal · ${formatDateShort(checkIn.date)}`, detail: snippet(hit, q), href: `/journal?date=${checkIn.date}`, score })
    }
  }
  for (const habit of data.habits) {
    const score = match(q, habit.title)
    if (score) results.push({ id: `habit:${habit.id}`, kind: 'habit', title: habit.title, detail: 'Habit', href: '/habits', score })
  }
  for (const goal of data.goals) {
    const score = match(q, goal.title, goal.milestones.map((milestone) => milestone.title))
    if (score) results.push({ id: `goal:${goal.id}`, kind: 'goal', title: goal.title, detail: 'Goal', href: '/goals', score })
  }
  return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, limit)
}
