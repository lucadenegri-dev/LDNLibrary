import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const COVERS_BUCKET = 'covers'
/** Dove supabase-js conserva la sessione sul dispositivo. Fissato qui per poterlo controllare. */
export const AUTH_STORAGE_KEY = 'libreria.auth'

let client: SupabaseClient | null = null

/** Il client si crea al primo uso, così i moduli puri si possono importare senza configurazione. */
export function getSupabase(): SupabaseClient {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
  if (!url || !key) {
    throw new Error('Configurazione Supabase mancante: compila .env.local')
  }
  client = createClient(url, key, {
    // L'accesso è solo con email e password: nessuna sessione arriva dall'indirizzo della pagina.
    auth: { storageKey: AUTH_STORAGE_KEY, detectSessionInUrl: false },
  })
  return client
}

/**
 * Vero se sul dispositivo c'è ancora una sessione salvata. Quando Supabase non riesce a rinnovarla
 * per mancanza di rete la conserva; la toglie solo se è davvero finita.
 */
export function hasStoredSession(): boolean {
  try {
    return localStorage.getItem(AUTH_STORAGE_KEY) !== null
  } catch {
    return false
  }
}

export function isSupabaseConfigured(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
}
