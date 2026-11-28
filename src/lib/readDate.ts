import type { ReadPrecision } from './types'

// Le date di lettura sono sempre testo 'AAAA-MM-GG' nel fuso del dispositivo.
// Non passano mai da `new Date(stringa)` né da `toISOString()`, che le
// leggerebbero come UTC e potrebbero spostarle di un giorno.

const MONTHS = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre',
]

const pad = (n: number) => String(n).padStart(2, '0')

export function toStoredDate(year: number, month = 1, day = 1): string {
  return `${year}-${pad(month)}-${pad(day)}`
}

export function todayLocal(now: Date = new Date()): string {
  return toStoredDate(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export function dateParts(date: string): { year: number; month: number; day: number } {
  const [year, month, day] = date.split('-').map(Number)
  return { year, month, day }
}

export function readYear(date: string): number {
  return dateParts(date).year
}

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? ''
}

export function formatReadDate(date: string, precision: ReadPrecision): string {
  const { year, month, day } = dateParts(date)
  if (precision === 'year') return String(year)
  if (precision === 'month') return `${monthName(month)} ${year}`
  return `${day} ${monthName(month)} ${year}`
}
