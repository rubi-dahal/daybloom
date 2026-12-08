import type { Category, DateKey, DayTemplate, RoutineItem, TemplateBlock } from '../types/models'
import { minutesToTime, timeToMinutes } from './dates'

export interface StarterInput {
  wakeTime: string
  sleepTime: string
  workStart?: string
  workEnd?: string
}

export interface StarterTemplate {
  id: 'college' | 'exam' | 'weekend' | 'blank'
  name: string
  description: string
  /** Day type the template is meant for. */
  dayTypeId: string | null
  build: (input: StarterInput) => TemplateBlock[]
}

const at = (base: string, offset: number) => minutesToTime(timeToMinutes(base) + offset)

function sleepBlock(input: StarterInput): TemplateBlock {
  return { title: 'Sleep', categoryName: 'Rest', startTime: input.sleepTime, endTime: input.wakeTime, priority: 'high' }
}

/** Starter routines offered during onboarding. Only added when you choose one. */
export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'college',
    name: 'College day',
    description: 'Classes, a focused study block, movement and a calm evening.',
    dayTypeId: 'day-college',
    build: (input) => {
      const start = input.workStart ?? '09:00'
      const end = input.workEnd ?? '16:00'
      return [
        { title: 'Morning routine', categoryName: 'Personal', startTime: input.wakeTime, endTime: at(input.wakeTime, 45), priority: 'medium' },
        { title: 'Classes', categoryName: 'College', startTime: start, endTime: end, priority: 'high' },
        { title: 'Walk or exercise', categoryName: 'Health', startTime: at(end, 60), endTime: at(end, 105), priority: 'medium' },
        { title: 'Study session', categoryName: 'Study', startTime: at(end, 150), endTime: at(end, 240), priority: 'high' },
        { title: 'Wind down', categoryName: 'Rest', startTime: at(input.sleepTime, -45), endTime: input.sleepTime, priority: 'low' },
        sleepBlock(input),
      ]
    },
  },
  {
    id: 'exam',
    name: 'Exam week',
    description: 'Three study blocks with breaks, revision and early sleep.',
    dayTypeId: 'day-exam',
    build: (input) => [
      { title: 'Morning routine', categoryName: 'Personal', startTime: input.wakeTime, endTime: at(input.wakeTime, 30), priority: 'medium' },
      { title: 'Study block 1', categoryName: 'Study', startTime: at(input.wakeTime, 60), endTime: at(input.wakeTime, 150), priority: 'high' },
      { title: 'Break', categoryName: 'Rest', startTime: at(input.wakeTime, 150), endTime: at(input.wakeTime, 170), priority: 'low' },
      { title: 'Study block 2', categoryName: 'Study', startTime: at(input.wakeTime, 170), endTime: at(input.wakeTime, 260), priority: 'high' },
      { title: 'Lunch and rest', categoryName: 'Rest', startTime: at(input.wakeTime, 300), endTime: at(input.wakeTime, 360), priority: 'low' },
      { title: 'Practice questions', categoryName: 'Study', startTime: at(input.wakeTime, 360), endTime: at(input.wakeTime, 450), priority: 'high' },
      { title: 'Walk', categoryName: 'Health', startTime: at(input.wakeTime, 480), endTime: at(input.wakeTime, 510), priority: 'medium' },
      { title: 'Light revision', categoryName: 'Study', startTime: at(input.sleepTime, -150), endTime: at(input.sleepTime, -90), priority: 'medium' },
      sleepBlock(input),
    ],
  },
  {
    id: 'weekend',
    name: 'Weekend',
    description: 'A slower morning, one focused block and plenty of free time.',
    dayTypeId: 'day-holiday',
    build: (input) => [
      { title: 'Slow morning', categoryName: 'Personal', startTime: at(input.wakeTime, 30), endTime: at(input.wakeTime, 120), priority: 'low' },
      { title: 'Weekly review', categoryName: 'Personal', startTime: at(input.wakeTime, 150), endTime: at(input.wakeTime, 180), priority: 'medium' },
      { title: 'Deep work or hobby', categoryName: 'Study', startTime: at(input.wakeTime, 210), endTime: at(input.wakeTime, 330), priority: 'medium' },
      { title: 'Outdoors', categoryName: 'Health', startTime: at(input.wakeTime, 450), endTime: at(input.wakeTime, 540), priority: 'medium' },
      sleepBlock(input),
    ],
  },
  {
    id: 'blank',
    name: 'Blank',
    description: 'Start from nothing and add blocks yourself.',
    dayTypeId: null,
    build: () => [],
  },
]

export function categoryIdForName(name: string, categories: Category[]): string {
  const match = categories.find((category) => category.name.toLowerCase() === name.toLowerCase())
  return match?.id ?? categories[0]?.id ?? 'cat-personal'
}

/** Turns template blocks into daily routine items for one day type. */
export function itemsFromBlocks(blocks: TemplateBlock[], params: { categories: Category[]; dayTypeId: string | null; startDate: DateKey }): RoutineItem[] {
  const now = Date.now()
  return blocks
    .filter((block) => block.title.trim() && block.startTime !== block.endTime)
    .map((block) => ({
      id: crypto.randomUUID(),
      title: block.title.trim(),
      categoryId: categoryIdForName(block.categoryName, params.categories),
      startTime: block.startTime,
      endTime: block.endTime,
      priority: block.priority,
      notes: block.notes,
      reminderMinutes: null,
      repeat: { kind: 'daily', startDate: params.startDate },
      dayTypeIds: params.dayTypeId ? [params.dayTypeId] : [],
      createdAt: now,
      updatedAt: now,
    }))
}

export function blocksFromItems(items: RoutineItem[], categories: Category[]): TemplateBlock[] {
  return items.map((item) => ({
    title: item.title,
    categoryName: categories.find((category) => category.id === item.categoryId)?.name ?? 'Personal',
    startTime: item.startTime,
    endTime: item.endTime,
    priority: item.priority,
    notes: item.notes,
  }))
}

export function templateFromItems(name: string, items: RoutineItem[], categories: Category[]): DayTemplate {
  return { id: crypto.randomUUID(), name, blocks: blocksFromItems(items, categories), createdAt: Date.now() }
}
