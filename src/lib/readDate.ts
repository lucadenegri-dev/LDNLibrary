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

/** La frase mostrata nella scheda: "Letto il 28 novembre 2026", "Letto ad aprile 2019", "Letto nel 2008". */
export function readSentence(date: string, precision: ReadPrecision): string {
  const { year, month, day } = dateParts(date)
  if (precision === 'year') return `Letto nel ${year}`
  if (precision === 'month') {
    const name = monthName(month)
    // "ad aprile", "ad agosto": la d eufonica davanti alla stessa vocale.
    return `Letto ${name.startsWith('a') ? 'ad' : 'a'} ${name} ${year}`
  }
  const dayText = day === 1 ? 'il 1º' : day === 8 || day === 11 ? `l'${day}` : `il ${day}`
  return `Letto ${dayText} ${monthName(month)} ${year}`
}

/** "In wishlist dal 20 novembre 2026", dal momento in cui il libro è stato inserito (un istante, non una data). */
export function wishlistSince(createdAt: string): string {
  const added = new Date(createdAt)
  if (createdAt === '' || Number.isNaN(added.getTime())) return 'In wishlist'
  const day = added.getDate()
  const from = day === 1 ? 'dal 1º' : day === 8 || day === 11 ? `dall'${day}` : `dal ${day}`
  return `In wishlist ${from} ${monthName(added.getMonth() + 1)} ${added.getFullYear()}`
}

const SHORT_MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']

/** Data breve per le righe dell'elenco: '28 nov', 'mag', oppure nulla se si conosce solo l'anno. */
export function shortReadDate(date: string, precision: ReadPrecision): string {
  const { month, day } = dateParts(date)
  const name = SHORT_MONTHS[month - 1] ?? ''
  if (precision === 'year') return ''
  return precision === 'month' ? name : `${day} ${name}`
}
