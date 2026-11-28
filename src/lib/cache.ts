import type { Book } from './types'

const KEY = 'libreria.books.v1'
const OWNER_KEY = 'libreria.books.owner'
const SIGNED_COVERS_KEY = 'libreria.covers.v1'

/** Indirizzi firmati delle foto di copertina, per percorso, con la loro scadenza. */
export type SignedCovers = Record<string, { url: string; expiresAt: number }>

/** Copia dell'ultimo elenco caricato, da mostrare quando il database non risponde. */
export function saveBooksCache(books: Book[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(books))
  } catch {
    // Spazio esaurito o navigazione privata: la copia locale è un di più, si va avanti senza.
  }
}

export function loadBooksCache(): Book[] | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Book[]) : null
  } catch {
    return null
  }
}

export function clearBooksCache(): void {
  try {
    localStorage.removeItem(KEY)
    localStorage.removeItem(OWNER_KEY)
    localStorage.removeItem(SIGNED_COVERS_KEY)
  } catch {
    // come sopra
  }
}

/** L'utente a cui appartiene la copia locale, cioè l'ultimo che è entrato su questo dispositivo. */
export function cacheOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY)
  } catch {
    return null
  }
}

export function loadSignedCovers(): SignedCovers {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SIGNED_COVERS_KEY) ?? '{}')
    return typeof parsed === 'object' && parsed !== null ? (parsed as SignedCovers) : {}
  } catch {
    return {}
  }
}

export function saveSignedCovers(covers: SignedCovers): void {
  try {
    localStorage.setItem(SIGNED_COVERS_KEY, JSON.stringify(covers))
  } catch {
    // come sopra
  }
}

/**
 * Da chiamare a ogni cambio di sessione. La copia locale appartiene a un solo utente:
 * si cancella quando la sessione finisce (uscita, scadenza) o quando entra qualcun altro,
 * così i libri di una persona non restano leggibili sul dispositivo per la successiva.
 */
export function claimBooksCache(userId: string | null): void {
  try {
    if (userId !== null && localStorage.getItem(OWNER_KEY) === userId) return
    clearBooksCache()
    if (userId !== null) localStorage.setItem(OWNER_KEY, userId)
  } catch {
    // come sopra
  }
}
