export type ParsedIsbn = { isbn13: string; isbn10: string | null }

function check13(first12: string): string {
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3)
  return String((10 - (sum % 10)) % 10)
}

function check10(first9: string): string {
  let sum = 0
  for (let i = 0; i < 9; i++) sum += Number(first9[i]) * (10 - i)
  const check = (11 - (sum % 11)) % 11
  return check === 10 ? 'X' : String(check)
}

/** Vero solo per un codice EAN-13 del mondo dei libri (prefisso 978 o 979). */
export function isBookBarcode(ean: string): boolean {
  return /^97[89]\d{10}$/.test(ean)
}

/**
 * Accetta ISBN-10 e ISBN-13 con o senza trattini e spazi.
 * Restituisce null se la forma o la cifra di controllo non tornano.
 */
export function parseIsbn(raw: string): ParsedIsbn | null {
  const clean = raw.replace(/[\s-]/g, '').toUpperCase()

  if (/^\d{13}$/.test(clean)) {
    if (!isBookBarcode(clean)) return null
    if (check13(clean.slice(0, 12)) !== clean[12]) return null
    if (!clean.startsWith('978')) return { isbn13: clean, isbn10: null }
    const core = clean.slice(3, 12)
    return { isbn13: clean, isbn10: core + check10(core) }
  }

  if (/^\d{9}[\dX]$/.test(clean)) {
    const core = clean.slice(0, 9)
    if (check10(core) !== clean[9]) return null
    const first12 = '978' + core
    return { isbn13: first12 + check13(first12), isbn10: clean }
  }

  return null
}
