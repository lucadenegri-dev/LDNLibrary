import { withStatus } from './dbError'
import { getSupabase } from './supabase'

// L'elenco delle email che possono registrarsi. Lo vede e lo modifica solo il proprietario;
// a farlo rispettare è il controllo delle registrazioni nel database (check_invite).

export type InviteErrorKind = 'invalid-email' | 'already-invited'

export class InviteError extends Error {
  kind: InviteErrorKind

  constructor(kind: InviteErrorKind) {
    super(`Invito: ${kind}`)
    this.name = 'InviteError'
    this.kind = kind
  }
}

/** Email in minuscolo e senza spazi, oppure null se non ha la forma di un'email. */
export function normalizeEmail(text: string): string | null {
  const email = text.trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

export async function listInvites(): Promise<string[]> {
  const { data, error, status } = await getSupabase().from('invites').select('email').order('email')
  if (error) throw withStatus(error, status)
  return (data ?? []).map((row) => String(row.email))
}

export async function addInvite(text: string): Promise<string> {
  const email = normalizeEmail(text)
  if (!email) throw new InviteError('invalid-email')
  const { error, status } = await getSupabase().from('invites').insert({ email })
  if (error) {
    // 23505: l'email è già nell'elenco.
    if ((error as { code?: string }).code === '23505') throw new InviteError('already-invited')
    throw withStatus(error, status)
  }
  return email
}

export async function removeInvite(text: string): Promise<void> {
  const email = normalizeEmail(text) ?? text.trim().toLowerCase()
  const { error, status } = await getSupabase().from('invites').delete().eq('email', email)
  if (error) throw withStatus(error, status)
}
