# Lettura dalla pagina dell'editore — progetto breve

Data: 29 novembre 2026. Approvato dall'utente dopo aver visto che Google Books associa l'ISBN
9788845901843 a un libro sbagliato, mentre la pagina Adelphi ha i dati giusti.

## Intento

Avere dati corretti e copertine grandi leggendo la pagina del libro sul sito dell'editore o di una
libreria, quando il catalogo di Google è sbagliato o povero.

## Come funziona

- **Automatico per Adelphi:** se l'ISBN inizia con 978-88-459 l'app legge
  `https://www.adelphi.it/libro/<isbn>` e usa quei dati al posto di Google. Se la lettura non
  riesce, prosegue con Google come prima.
- **"Incolla il link":** nella schermata di aggiunta si può incollare l'indirizzo della pagina di un
  libro; l'app ne ricava i dati.
- **Dati letti:** quelli che i siti espongono per motori di ricerca e anteprime (schema.org `Book`,
  poi OpenGraph). Per Adelphi anche sottotitolo, sinossi completa, traduzione, collana e prezzo di
  copertina dalla pagina.
- **Nuovi dati del libro:** collana e traduzione (colonne `series`, `translator`). Il prezzo letto
  riempie il campo già esistente.
- **Copertina:** si salva il link all'immagine del sito, non una copia. Per Adelphi l'app chiede la
  larghezza adatta (400 in griglia, 800 nella scheda).

## Il vincolo e la funzione

Un sito nel browser non può leggere le pagine di un altro sito. Serve un intermediario: la funzione
`book-page` su Supabase (`supabase/functions/book-page/index.ts`), che scarica la pagina e la
restituisce all'app. La lettura dei dati avviene nell'app, così si può correggere senza reinstallare
la funzione.

Regole della funzione: risponde solo a un utente con accesso effettuato; accetta solo indirizzi
`https` di siti pubblici (niente indirizzi numerici o interni); segue al massimo tre reindirizzamenti
ricontrollandoli; tempo massimo 8 secondi; solo pagine HTML fino a 2 MB.

## Approcci

1. **Funzione che restituisce la pagina, lettura nell'app.** *Scelto.*
2. Funzione che legge i dati e restituisce solo quelli: ogni correzione richiederebbe all'utente di
   reinstallarla.
3. Open Library come seconda fonte: il 29/11/2026 il servizio rifiutava le connessioni; rimandata.

## Limiti dichiarati all'utente

- Se un sito cambia struttura, i dettagli possono smettere di arrivare finché non si aggiorna l'app.
- Le condizioni d'uso dei siti non sono state verificate; l'uso è una pagina alla volta, personale.
- Senza la funzione installata l'app funziona come prima, con il solo Google Books.
