/**
 * Legge un prezzo scritto a mano: '12,50', '12.50', '12,5 €'.
 * Campo vuoto → null (nessun prezzo); testo che non è un prezzo → 'invalid'.
 */
export function parsePrice(text: string): number | null | 'invalid' {
  const clean = text.replace(/€/g, '').trim()
  if (clean === '') return null
  if (!/^\d+([.,]\d+)?$/.test(clean)) return 'invalid'
  const value = Number(clean.replace(',', '.'))
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 'invalid'
}

/** 12.5 → '12,50' — il testo da mostrare nel campo quando si modifica. */
export function priceInputText(value: number | null): string {
  return value === null ? '' : value.toFixed(2).replace('.', ',')
}

/** 12.5 → '12,50 €' */
export function formatPrice(value: number): string {
  return `${priceInputText(value)} €`
}

/** Vero solo per un indirizzo http o https completo: gli altri testi non diventano collegamenti. */
export function isWebLink(text: string): boolean {
  try {
    const url = new URL(text.trim())
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== ''
  } catch {
    return false
  }
}

/** 'https://www.adelphi.it/libro/…' → 'adelphi.it'. Un testo che non è un indirizzo resta com'è. */
export function siteName(text: string): string {
  if (!isWebLink(text)) return text
  return new URL(text.trim()).hostname.replace(/^www\./, '')
}
