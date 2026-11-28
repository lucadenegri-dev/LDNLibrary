import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const COVERS_BUCKET = 'covers'

let client: SupabaseClient | null = null

/** Il client si crea al primo uso, così i moduli puri si possono importare senza configurazione. */
export function getSupabase(): SupabaseClient {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
  if (!url || !key) {
    throw new Error('Configurazione Supabase mancante: compila .env.local')
  }
  client = createClient(url, key)
  return client
}

export function isSupabaseConfigured(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
}
