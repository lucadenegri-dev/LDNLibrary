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
