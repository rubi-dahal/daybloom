import NepaliDate from 'nepali-date-converter'
import type { DateKey } from '../types/models'
import { fromDateKey } from './dates'

/** Bikram Sambat (BS) date for an AD date key, e.g. "21 Mangsir 2083". */
export function formatNepaliDate(key: DateKey): string | null {
  try {
    return new NepaliDate(fromDateKey(key)).format('DD MMMM YYYY')
  } catch {
    // Outside the converter's supported range.
    return null
  }
}
