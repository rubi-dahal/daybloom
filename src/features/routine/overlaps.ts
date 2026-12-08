import type { DayAssignment, DayType, RoutineItem } from '../../types/models'
import { addDaysKey, timesOverlap, toDateKey } from '../../lib/dates'
import { itemAppliesOn, resolveDayTypeId } from '../../lib/routine'

const HORIZON_DAYS = 28

function horizonStart(item: RoutineItem): string {
  const today = toDateKey()
  return item.repeat.startDate > today ? item.repeat.startDate : today
}

/** Items that share at least one upcoming day with `item` and overlap in time. */
export function overlapsFor(item: RoutineItem, others: RoutineItem[], dayTypes: DayType[], assignments: DayAssignment[]): RoutineItem[] {
  const found = new Map<string, RoutineItem>()
  const start = horizonStart(item)
  for (let offset = 0; offset < HORIZON_DAYS; offset += 1) {
    const date = addDaysKey(start, offset)
    const dayType = resolveDayTypeId(date, dayTypes, assignments)
    if (!itemAppliesOn(item, date, dayType)) continue
    for (const other of others) {
      if (found.has(other.id)) continue
      if (itemAppliesOn(other, date, dayType) && timesOverlap(item.startTime, item.endTime, other.startTime, other.endTime)) found.set(other.id, other)
    }
  }
  return [...found.values()]
}

/** Ids of every item that overlaps another on some upcoming day. */
export function overlappingIds(items: RoutineItem[], dayTypes: DayType[], assignments: DayAssignment[]): Set<string> {
  const ids = new Set<string>()
  const today = toDateKey()
  for (let offset = 0; offset < HORIZON_DAYS; offset += 1) {
    const date = addDaysKey(today, offset)
    const dayType = resolveDayTypeId(date, dayTypes, assignments)
    const applying = items.filter((item) => itemAppliesOn(item, date, dayType))
    for (let i = 0; i < applying.length; i += 1) {
      for (let j = i + 1; j < applying.length; j += 1) {
        if (timesOverlap(applying[i].startTime, applying[i].endTime, applying[j].startTime, applying[j].endTime)) {
          ids.add(applying[i].id)
          ids.add(applying[j].id)
        }
      }
    }
  }
  return ids
}
