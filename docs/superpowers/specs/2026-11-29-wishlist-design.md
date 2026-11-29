# Wishlist — progetto breve

Data: 29 novembre 2026. Aggiunta al progetto `2026-11-28-libreria-design.md`, che escludeva la
lista "da leggere": l'utente ora la vuole.

## Intento

Tenere, accanto ai libri letti, i libri che si vogliono leggere, e spostarli tra i letti quando
vengono finiti, senza reinserirli.

## Come funziona (approvato dall'utente)

- **Due sezioni** nella schermata principale: "Letti" (com'era, per anno di lettura) e "Wishlist"
  (stesso scaffale, senza anni, ultimo aggiunto per primo).
- **Aggiunta:** il "+" funziona come prima. Nella scheda si sceglie tra "L'ho letto" e "Lo voglio
  leggere"; la scelta parte dalla sezione aperta. Per la wishlist la data di lettura non si chiede.
- **Scheda di un libro in wishlist:** stessi dati; al posto di "Letto il…" il bottone "L'ho letto",
  che chiede la data (oggi, modificabile) e sposta il libro tra i letti.
- La ricerca cerca nella sezione aperta. L'avviso di libro già presente dice in quale lista si trova.
  Il backup contiene entrambe le liste.

## Non obiettivi

Priorità o ordinamento manuale, prezzo, dove comprare, una terza lista "lo sto leggendo".

## Approcci

1. **Una colonna `status` sulla tabella `books`** (`read` oppure `wishlist`), con `read_date`
   facoltativa per la wishlist. *Scelto:* spostare un libro tra i letti è una modifica di due campi,
   e scheda, ricerca, copertine e backup funzionano senza duplicazioni.
2. Una tabella separata per la wishlist: richiederebbe di copiare il libro da una tabella all'altra
   e di duplicare permessi e codice. Scartato.

## Scelte mie

- La sezione aperta sta nell'indirizzo (`?lista=wishlist`), così tornando indietro dalla scheda si
  ritrova la sezione giusta.
- La scelta "L'ho letto / Lo voglio leggere" compare anche in modifica: permette di rimettere in
  wishlist un libro segnato come letto per errore.
- Nella scheda di un libro in wishlist compare "In wishlist dal <data di inserimento>".
- I libri già salvati, e quelli nella copia locale precedente, valgono come letti.

## Database

Va eseguito dall'utente prima di usare la nuova versione:

```sql
alter table public.books add column if not exists status text not null default 'read';
alter table public.books alter column read_date drop not null;
```

Lo script completo aggiunge anche i vincoli: `status` ammette solo i due valori, e un libro letto
deve avere la data.
