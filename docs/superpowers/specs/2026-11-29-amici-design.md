# Account per gli amici — progetto breve

Data: 29 novembre 2026. Approvato dall'utente. Sostituisce il vincolo "un solo utente" del progetto
iniziale; la condivisione dei libri tra utenti resta esclusa.

## Intento

Permettere ad alcuni amici di usare l'app, ciascuno con il proprio diario separato, senza aprire
le registrazioni a chiunque e senza che il proprietario debba creare gli account o conoscerne le
password.

## Come funziona (approvato)

- **Registrazione su invito.** Nella schermata di accesso c'è "Crea un account" (email e password
  scelte dall'amico). Riesce solo se l'email è nell'elenco degli invitati; altrimenti
  "Questa email non è stata invitata."
- **Proprietario.** È l'account più vecchio del progetto, fissato dallo script SQL. Solo lui vede,
  nelle Impostazioni, la sezione "Amici" (aggiungi e togli email invitate) e la chiave di Google
  Books.
- **Chiave condivisa.** La chiave di Google Books è una sola, salvata dal proprietario; tutti gli
  utenti la usano per le ricerche.
- **Cambio password** nelle Impostazioni, per tutti.
- **Diari separati.** Nessun utente vede i libri degli altri (già garantito dai permessi esistenti).

## Approcci per limitare le registrazioni

1. **Controllo "Before User Created" di Supabase** con una funzione nel database che ammette solo le
   email in elenco. *Scelto:* previsto dalla piattaforma, disponibile sul piano gratuito, il rifiuto
   arriva con un messaggio chiaro.
2. Un trigger sulla tabella degli utenti che fa fallire l'inserimento: funziona ma l'errore è
   generico ("Database error saving new user") e la documentazione non lo indica per questo uso.
3. Registrazioni chiuse e account creati a mano dal proprietario: niente pagina di registrazione,
   e il proprietario conoscerebbe le password. Scartato dall'utente.

## Database

- `app_settings`: una sola riga con `owner_id` e `google_books_key`. Tutti gli utenti con accesso la
  leggono; solo il proprietario la modifica. Alla creazione prende la chiave già salvata dal
  proprietario nella vecchia tabella `settings`, che resta ma non è più usata.
- `invites`: le email invitate, in minuscolo. Solo il proprietario le legge e le modifica; il
  controllo delle registrazioni le legge.
- Funzione `check_invite(event jsonb)`: ammette l'email se è in elenco, altrimenti errore 403.

## Passaggi dell'utente su Supabase

1. Eseguire lo script SQL aggiornato.
2. Authentication → Hooks → Before User Created → funzione Postgres `public.check_invite`.
3. Authentication → Sign In / Providers: riattivare "Allow new users to sign up" e disattivare
   "Confirm email".

## Limiti dichiarati all'utente

- Con la conferma via email disattivata, chi conoscesse l'email di un invitato potrebbe registrarsi
  al suo posto prima di lui. Togliere l'email dall'elenco dopo la registrazione chiude il rischio.
- Nessun "password dimenticata": la reimposta il proprietario dal pannello Supabase.
- Il proprietario del progetto Supabase può leggere i dati di tutti dal pannello.
- Da verificare dal vivo: che con la conferma disattivata la registrazione faccia entrare subito.
