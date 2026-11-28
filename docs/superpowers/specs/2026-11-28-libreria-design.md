# Libreria — progetto

Data: 28 novembre 2026

## Intento

Un diario di lettura personale. Per ogni libro letto si conserva la copertina
dell'edizione effettivamente letta, quando è stato letto, una breve descrizione
che aiuti a ricordarlo e una nota personale. Lo scopo è ricordarsi dei libri
letti, non catalogare una biblioteca.

L'app è per una sola persona, che la usa soprattutto dal telefono, col libro in
mano, e ogni tanto dal computer.

## Obiettivi

- Aggiungere un libro dal telefono in meno di un minuto.
- Trovare l'edizione esatta: si inquadra il codice a barre sul retro (ISBN) e
  l'app propone quella edizione con copertina, editore e anno.
- Avere per ogni libro: copertina, titolo, autore, editore, anno, data di
  lettura, descrizione, nota personale.
- La descrizione arriva dal catalogo Google Books e si può modificare.
- Gli stessi libri si vedono su telefono e computer.
- Tutto gratuito.

## Non obiettivi

- Nessuna intelligenza artificiale (decisione dell'utente).
- Niente voti o stelle, lista "da leggere", statistiche, condivisione.
- Un solo utente: niente profili, niente libreria condivisa.
- Niente app nativa per iPhone o Android.
- Niente aggiunta o modifica di libri senza connessione.
- Una sola data di lettura per libro. Una rilettura si registra aggiungendo di
  nuovo il libro.

## Anti-obiettivi

L'app ha fallito, anche se funziona, se:

- aggiungere un libro richiede molti passaggi o molta digitazione;
- la copertina mostrata non è quella dell'edizione letta e non c'è modo
  semplice di correggerla;
- i libri inseriti si perdono.

## Vincoli

- **Google Books API** richiede una chiave gratuita. Senza chiave le richieste
  vengono rifiutate per limite superato (provato il 28/11/2026). La quota
  giornaliera con chiave non è scritta nella documentazione.
- **Termini delle API Google** (sezione 5.e): vietato creare copie permanenti
  dei contenuti restituiti. Per questo le copertine di Google Books si
  salvano come link, non come copia dell'immagine.
- **Supabase, piano gratuito**: il progetto viene messo in pausa dopo circa una
  settimana senza attività sul database; Supabase avvisa per email e il
  progetto si riattiva a mano dal pannello. Limiti: 500 MB di database, 1 GB
  di file, 2 progetti attivi.
- **Fotocamera sul telefono**: funziona solo su pagine https, quindi per usarla
  dal telefono l'app va pubblicata su un indirizzo web.
- **iPhone**: il lettore di codici a barre integrato nel browser non c'è su
  Safari, serve una libreria JavaScript che funzioni su iPhone e Android.

## Approcci considerati

1. **Dati solo sul telefono.** Nessun account, i libri restano nel telefono,
   backup con un file da esportare. Il più semplice, ma dal computer non si
   vedono gli stessi libri e senza backup si perde tutto col telefono.
2. **Dati sincronizzati su Supabase.** *Scelto dall'utente.* I libri stanno in
   un database online e si ritrovano su ogni dispositivo dopo il login. Costa
   un account in più, un login e la pausa per inattività del piano gratuito.
3. **App nativa per iPhone.** Scartata: per tenerla installata serve
   l'abbonamento sviluppatore Apple da 99 $ l'anno.

## Come funziona

Scelte dell'utente: Google Books per i dati dei libri, edizione esatta,
niente IA, uso soprattutto dal telefono, dati su Supabase. Il resto di questa
sezione sono scelte mie, da correggere se non convincono.

### Forma dell'app

Una pagina web in italiano che si aggiunge alla schermata Home del telefono e
si apre come un'app. Dal computer si usa nel browser, allo stesso indirizzo.

### Schermate

**Accesso.** Email e password. Un solo account, creato dal pannello Supabase;
poi le nuove registrazioni si disattivano dallo stesso pannello. Ho scelto la password e
non il link via email perché su iPhone il link si apre in Safari e non
nell'app installata, e il login non passerebbe.

**Libreria** (schermata principale).

```
 Libreria                  [cerca]  [⚙]
 2026
 ┌────┐ ┌────┐ ┌────┐
 │cop.│ │cop.│ │cop.│
 └────┘ └────┘ └────┘
 2025
 ┌────┐ ┌────┐
 │cop.│ │cop.│
 └────┘ └────┘
                              ( + )
```

Griglia di copertine, i più recenti in alto, raggruppati per anno di lettura.
Ricerca per titolo o autore. Il bottone "+" apre l'aggiunta.

**Aggiungi libro.** Tre modi, nello stesso schermo:

1. inquadrare il codice a barre con la fotocamera (modo principale);
2. digitare l'ISBN;
3. cercare per titolo e autore, e scegliere da un elenco di edizioni che
   mostra copertina, editore e anno di ciascuna.

Scelta l'edizione, compare la scheda già compilata:

```
 ┌──────┐  Il nome della rosa
 │ cop. │  Umberto Eco
 └──────┘  Bompiani, 1989
 [cambia copertina]

 Letto il:  [ 28 nov 2026 ▾ ]
 Descrizione
 [ testo dal catalogo, modificabile     ]
 La mia nota
 [                                      ]
                 [ Salva ]
```

Casi particolari:

- **ISBN non trovato:** l'app propone la ricerca per titolo, e in ultima
  istanza l'inserimento a mano di tutti i campi.
- **Copertina mancante o sbagliata:** "cambia copertina" permette di scattare
  una foto o scegliere un'immagine.
- **Libro già presente** (stesso ISBN): avviso, ma si può salvare lo stesso.

**Scheda libro.** Copertina grande, dati dell'edizione, data di lettura,
descrizione, nota. Da qui si modifica tutto e si elimina il libro, con
conferma.

**Impostazioni.** Chiave Google Books, esportazione di un file di backup,
uscita dall'account.

### Data di lettura

Una data per libro, quella in cui è stato finito, proposta uguale a oggi. Per
i libri letti tempo fa si può indicare solo mese e anno, o solo l'anno.

### Dati

Tabella `books` su Supabase, una riga per libro, visibile solo al
proprietario (row level security su `user_id`):

| Campo | Contenuto |
|---|---|
| `title`, `authors`, `publisher`, `published_date` | dati dell'edizione |
| `isbn`, `page_count`, `language`, `google_volume_id` | identificazione dell'edizione |
| `description` | testo dal catalogo, modificabile |
| `note` | nota personale |
| `read_date`, `read_precision` | data di lettura e precisione: giorno, mese o anno |
| `cover_url` | link alla copertina di Google Books |
| `cover_path` | percorso della foto caricata dall'utente; se presente ha la precedenza |
| `created_at`, `updated_at` | date tecniche |

Le foto di copertina caricate dall'utente vengono rimpicciolite sul telefono
e salvate in un contenitore privato di Supabase Storage.

La chiave di Google Books si inserisce una volta nelle Impostazioni e si salva
nell'account Supabase dell'utente, in una tabella `settings` leggibile solo da
lui. Così non finisce nel codice né nella pagina pubblicata, e vale su tutti i
dispositivi.

### Quando manca la rete o Supabase è in pausa

L'app tiene sul dispositivo una copia dell'ultimo elenco caricato e la mostra
in sola lettura. Se Supabase è in pausa, un messaggio lo dice in chiaro e
spiega che va riattivato dal pannello. Aprire l'app conta come attività:
usandola almeno una volta a settimana la pausa non scatta.

**Richiamo automatico (scelta dell'utente).** Chi finisce un libro ogni due o
tre settimane troverebbe il progetto in pausa quasi ogni volta. Per evitarlo,
un automatismo gratuito interroga il database due volte a settimana e lo tiene
sveglio. L'utente sa che è un pezzo in più e che aggira la regola di
inattività del piano gratuito, che Supabase può cambiare.

Scelte mie su come farlo:

- il richiamo legge una tabellina `keepalive` senza dati personali, usando
  solo la chiave pubblica del progetto: nessuna credenziale riservata esce da
  Supabase;
- parte da un servizio di pianificazione gratuito legato a dove si pubblica
  il sito (per esempio un'azione pianificata di GitHub, se il codice sta lì).
  Si attiva quindi insieme alla pubblicazione, con il via libera dell'utente;
- GitHub sospende le azioni pianificate dopo 60 giorni senza modifiche al
  repository: se si usa GitHub va previsto, altrimenti si sceglie un altro
  servizio;
- il messaggio "database in pausa" nell'app resta, nel caso il richiamo salti.

### Backup

"Esporta" scarica un file JSON con tutti i libri (dati, descrizioni, note,
link delle copertine). Serve come copia di sicurezza leggibile e indipendente
da Supabase.

Scelte mie per la prima versione:

- il file non contiene le foto di copertina caricate dall'utente, che restano
  solo su Supabase Storage;
- non c'è un "Importa": il file è una copia di sicurezza, il ripristino
  automatico si aggiunge se e quando serve.

### Catalogo

Google Books è l'unico catalogo della prima versione (scelta dell'utente).
Se alla verifica iniziale molte edizioni italiane non si trovano per ISBN, ci
si ferma e si decide con l'utente se aggiungere una seconda fonte, per esempio
Open Library, che il 28/11/2026 aveva 21 edizioni italiane de "Il nome della
rosa", 14 con copertina.

Se Google Books rifiuta le chiamate fatte direttamente dal browser, il
ripiego è una funzione su Supabase che fa da tramite; il sito resta statico.

### Copertine di Google Books

Si salva il link. Il browser può tenere l'immagine in cache per il tempo che
Google indica nelle intestazioni della risposta, cosa che i termini
consentono; oltre quel tempo, senza rete, al posto della copertina compare un
riquadro con titolo e autore. Se un giorno un link smette di funzionare, la
copertina si sostituisce con una foto.

### Tecnologia

- Sito statico: Vite, TypeScript, React.
- `supabase-js` per accesso, dati e file.
- Installabile sulla Home (manifest e service worker).
- Google Books chiamato direttamente dal browser.
- Test automatici sulla logica: lettura delle risposte di Google Books,
  validazione dell'ISBN, gestione delle date.

### Pubblicazione

Si sviluppa e si prova prima sul computer. Per usarla dal telefono va
pubblicata su un servizio gratuito per siti statici (per esempio GitHub Pages,
Netlify o Cloudflare Pages). Quale servizio e quando pubblicare lo decide
l'utente a quel punto: nulla viene pubblicato senza il suo via libera.

### Cosa deve fare l'utente

Sono passaggi che richiedono i suoi account, quindi non posso farli io:

1. creare un progetto gratuito su Supabase e darmi indirizzo e chiave pubblica
   del progetto;
2. eseguire nel pannello Supabase lo script SQL che preparo (tabelle e
   permessi);
3. creare la chiave gratuita di Google Books nella console Google Cloud;
4. creare il proprio utente dal pannello Supabase e poi disattivare le
   registrazioni. L'app ha quindi solo l'accesso, non la registrazione.

## Da verificare all'inizio

Non ho potuto provarli senza una chiave:

- che Google Books risponda alle chiamate fatte direttamente dal browser;
- la qualità e la presenza delle copertine per le edizioni italiane.

Se le copertine di Google Books si rivelano scarse, il ripiego è la foto fatta
dall'utente, già prevista.

## Lasciato a chi costruisce

- Libreria per leggere i codici a barre.
- Aspetto grafico: colori, caratteri, dettagli delle schermate.
- Dimensione delle copertine richieste a Google Books e delle foto caricate.
- Struttura interna del codice.
- Come tenere la copia locale dell'elenco.
