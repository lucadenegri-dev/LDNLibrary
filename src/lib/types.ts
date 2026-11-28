export type ReadPrecision = 'day' | 'month' | 'year'

/** Un'edizione come la restituisce il catalogo, già ripulita. */
export type Edition = {
  googleVolumeId: string
  title: string
  /** Nomi uniti da ", "; stringa vuota se mancano. */
  authors: string
  publisher: string | null
  /** Come arriva dal catalogo: '1989', '2018-02' oppure '2018-02-13'. */
  publishedDate: string | null
  /** Sempre in forma ISBN-13, oppure null. */
  isbn: string | null
  pageCount: number | null
  language: string | null
  /** Testo senza HTML; stringa vuota se manca. */
  description: string
  coverUrl: string | null
}

/** I dati di un libro che l'utente può scrivere. */
export type BookDraft = {
  title: string
  authors: string
  publisher: string | null
  publishedDate: string | null
  isbn: string | null
  pageCount: number | null
  language: string | null
  googleVolumeId: string | null
  description: string
  note: string
  /** 'AAAA-MM-GG'; con precisione mese o anno le parti mancanti valgono 01. */
  readDate: string
  readPrecision: ReadPrecision
  /** Link alla copertina di Google Books. */
  coverUrl: string | null
  /** Percorso della foto caricata dall'utente; se presente ha la precedenza su coverUrl. */
  coverPath: string | null
}

export type Book = BookDraft & { id: string; createdAt: string; updatedAt: string }
