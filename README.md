# Libreria

Un diario di lettura personale: per ogni libro la copertina dell'edizione letta, quando è stato
letto, una descrizione e una nota. Accanto ai libri letti c'è una wishlist dei libri da leggere,
con prezzo e dove comprarli. Si usa soprattutto dal telefono, inquadrando il codice a barre
sul retro del libro.

I dati stanno in un progetto Supabase personale; le edizioni e le copertine arrivano da Google
Books. Il progetto completo è in `docs/superpowers/specs/2026-11-28-libreria-design.md`.

## Preparazione (una volta sola)

### 1. Supabase

1. Crea un progetto gratuito su [supabase.com](https://supabase.com).
2. Apri **SQL Editor**, incolla il contenuto di `supabase/schema.sql` ed eseguilo.
3. In **Authentication → Users** scegli **Add user**, inserisci email e password e spunta la
   conferma automatica. È l'utente con cui entrerai nell'app.
4. In **Authentication → Sign In / Providers** disattiva le nuove registrazioni.
5. Copia `.env.example` in `.env.local` e inserisci indirizzo del progetto e chiave pubblica
   (**Project Settings → API**). Sono valori pubblici; `.env.local` non finisce in git.

### 2. Google Books

1. Nella [console Google Cloud](https://console.cloud.google.com/apis/library/books.googleapis.com)
   abilita la **Books API** e crea una **chiave API**, limitandola alla sola Books API.
2. Avvia l'app, entra, apri **Impostazioni** e incolla la chiave. Resta salvata nel tuo account
   Supabase, non nel codice.

### 3. Lettura dalla pagina dell'editore (facoltativa)

Per i libri Adelphi, e per qualsiasi pagina di libro incollata a mano, l'app può leggere i dati
direttamente dal sito dell'editore: titolo, sinossi completa, collana, traduzione, prezzo e una
copertina grande. Un sito nel browser non può leggere le pagine di un altro sito, quindi serve una
piccola funzione su Supabase che fa da tramite.

1. Nel pannello Supabase apri **Edge Functions** e scegli **Deploy a new function → Via Editor**.
2. Nome della funzione: `book-page`.
3. Incolla il contenuto di `supabase/functions/book-page/index.ts` e premi **Deploy**.

In alternativa, con la CLI di Supabase: `supabase functions deploy book-page`.

La funzione risponde solo a chi ha fatto l'accesso all'app e solo per pagine web pubbliche in
`https`. Senza di essa l'app funziona lo stesso, usando il solo Google Books.

### 4. Account per gli amici (facoltativo)

Ogni utente ha il proprio diario, separato dagli altri. Le registrazioni sono su invito: può
creare un account solo chi ha l'email nell'elenco che gestisci dalle Impostazioni dell'app
(sezione **Amici**, visibile solo a te, cioè all'account più vecchio del progetto).

Dopo aver eseguito `supabase/schema.sql`:

1. **Authentication → Hooks**: aggiungi il controllo **Before User Created**, di tipo Postgres,
   scegliendo la funzione `public.check_invite`.
2. **Authentication → Sign In / Providers**: attiva **Allow new users to sign up** e disattiva
   **Confirm email**, così chi si registra entra subito.

Attiva le registrazioni solo dopo il punto 1: senza quel controllo chiunque potrebbe registrarsi.

Da sapere: la chiave di Google Books è una sola e vale per tutti; non c'è "password dimenticata"
(la reimposti tu dal pannello Supabase); dal pannello puoi leggere i dati di tutti gli utenti.

### Aggiornamenti del database

`supabase/schema.sql` si può rieseguire per intero in qualsiasi momento: aggiunge solo ciò che
manca. Quando una versione nuova dell'app introduce colonne nuove, lo script va rieseguito
**prima** di pubblicarla, altrimenti i salvataggi falliscono. La versione precedente dell'app
continua a funzionare anche con il database già aggiornato.

## Comandi

```bash
npm install        # la prima volta
npm run dev        # avvia l'app su http://localhost:5173
npm test           # test automatici
npm run typecheck  # controllo dei tipi
npm run build      # prepara il sito in dist/
```

La fotocamera funziona su `localhost` e sui siti https: per usarla dal telefono l'app va
pubblicata.

## Pubblicazione

Il sito si pubblica da solo su GitHub Pages a ogni modifica del ramo `main`
(`.github/workflows/deploy.yml`): esegue i test, costruisce il sito e lo mette online.
Indirizzo e chiave pubblica di Supabase stanno nelle variabili del repository
(**Settings → Secrets and variables → Actions → Variables**), non nel codice.

`.github/workflows/keepalive.yml` interroga il database il lunedì e il giovedì per evitare la
pausa del piano gratuito di Supabase. GitHub sospende le azioni pianificate dopo 60 giorni senza
modifiche al repository: arriva un'email di avviso e si riattiva dalla scheda **Actions**.

Dopo la pubblicazione conviene limitare la chiave di Google Books al solo indirizzo del sito
(console Google Cloud → Credenziali → Restrizioni applicazione → Siti web).

## Da sapere

- **Pausa di Supabase.** Sul piano gratuito il progetto va in pausa dopo circa una settimana senza
  attività. L'app lo segnala e mostra l'ultimo elenco salvato, in sola lettura. Si riattiva dal
  pannello Supabase. Un richiamo automatico lo tiene sveglio (vedi Pubblicazione).
- **Copertine.** Quelle di Google Books sono salvate come link. Se una manca o non è quella giusta,
  "Cambia copertina" nella scheda permette di fotografarla.
- **Backup.** Impostazioni → Esporta backup scarica un file con dati, descrizioni e note. Non
  contiene le foto caricate.
- **Lettore di codici a barre.** `zxing-wasm` è fissato alla versione richiesta da
  `barcode-detector`: se aggiorni l'uno, riallinea l'altro.
- **Icone.** Si rigenerano con `python3 scripts/make-icons.py` (richiede Pillow).
