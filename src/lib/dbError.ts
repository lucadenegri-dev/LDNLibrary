/**
 * supabase-js restituisce lo stato HTTP accanto all'errore, non dentro. Lo si attacca all'errore
 * prima di rilanciarlo, perché è da lì che errors.ts riconosce un database in pausa (540, 503)
 * o una sessione rifiutata (401).
 */
export function withStatus(error: unknown, status: number): unknown {
  const base = typeof error === 'object' && error !== null ? error : new Error(String(error))
  return Object.assign(base, { status })
}
