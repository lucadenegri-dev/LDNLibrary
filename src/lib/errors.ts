export type ProblemKind = 'offline' | 'unreachable' | 'auth' | 'other'

const UNREACHABLE_STATUS = new Set([0, 502, 503, 504, 540])
const NETWORK_MESSAGE = /failed to fetch|load failed|networkerror|fetch failed|network request failed/i
const AUTH_MESSAGE = /jwt expired|invalid jwt|not authenticated/i

/**
 * Traduce un errore qualsiasi (di rete, di Supabase) in un caso che l'utente può capire.
 * `online` è lo stato del dispositivo (navigator.onLine).
 */
export function classifyError(err: unknown, online: boolean): ProblemKind {
  if (!online) return 'offline'

  const info = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : {}
  const status = typeof info.status === 'number' ? info.status : null
  const message = typeof info.message === 'string' ? info.message : ''

  if (status === 401 || info.code === 'PGRST301' || AUTH_MESSAGE.test(message)) return 'auth'
  // Un progetto Supabase in pausa non risponde o risponde con un errore del gateway.
  if (err instanceof TypeError || NETWORK_MESSAGE.test(message)) return 'unreachable'
  if (status !== null && UNREACHABLE_STATUS.has(status)) return 'unreachable'
  return 'other'
}

export function problemMessage(kind: ProblemKind): string {
  switch (kind) {
    case 'offline':
      return "Sei senza connessione. Vedi l'ultimo elenco salvato; per aggiungere o modificare serve la rete."
    case 'unreachable':
      return "Non riesco a raggiungere il database. Se non usi l'app da tempo potrebbe essere in pausa: riattivalo dal pannello Supabase."
    case 'auth':
      return 'Sessione scaduta. Accedi di nuovo.'
    case 'other':
      return 'Qualcosa non ha funzionato. Riprova.'
  }
}
