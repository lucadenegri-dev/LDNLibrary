-- Libreria: tabelle, permessi e contenitore delle foto.
-- Si esegue nell'editor SQL del pannello Supabase. Si può rieseguire senza danni.

-- Libri -----------------------------------------------------------------------

create table if not exists public.books (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title            text not null,
  authors          text not null default '',
  publisher        text,
  published_date   text,
  isbn             text,
  page_count       integer,
  language         text,
  google_volume_id text,
  description      text not null default '',
  note             text not null default '',
  read_date        date,
  read_precision   text not null default 'day'
                   check (read_precision in ('day', 'month', 'year')),
  cover_url        text,
  cover_path       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Dati aggiunti in seguito: su un database già creato le colonne si aggiungono qui.
alter table public.books add column if not exists subtitle   text;
alter table public.books add column if not exists categories text;
alter table public.books add column if not exists dimensions text;

-- Wishlist: ogni libro è tra i letti ('read') oppure tra quelli da leggere ('wishlist').
-- Un libro in wishlist non ha data di lettura e può avere prezzo e dove comprarlo.
alter table public.books add column if not exists status text not null default 'read';
alter table public.books alter column read_date drop not null;
alter table public.books add column if not exists price numeric(8,2);
alter table public.books add column if not exists where_to_buy text;

-- Dati letti dalla pagina dell'editore: collana e traduzione.
alter table public.books add column if not exists series     text;
alter table public.books add column if not exists translator text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'books_status_check') then
    alter table public.books
      add constraint books_status_check check (status in ('read', 'wishlist'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'books_read_date_check') then
    alter table public.books
      add constraint books_read_date_check check (status = 'wishlist' or read_date is not null);
  end if;
end $$;

create index if not exists books_user_read_date_idx
  on public.books (user_id, read_date desc);

alter table public.books enable row level security;

drop policy if exists "books: il proprietario legge" on public.books;
create policy "books: il proprietario legge" on public.books
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "books: il proprietario inserisce" on public.books;
create policy "books: il proprietario inserisce" on public.books
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "books: il proprietario modifica" on public.books;
create policy "books: il proprietario modifica" on public.books
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "books: il proprietario elimina" on public.books;
create policy "books: il proprietario elimina" on public.books
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.books to authenticated;

-- Impostazioni (chiave di Google Books) ---------------------------------------

create table if not exists public.settings (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  google_books_key text not null default ''
);

alter table public.settings enable row level security;

drop policy if exists "settings: il proprietario legge" on public.settings;
create policy "settings: il proprietario legge" on public.settings
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "settings: il proprietario inserisce" on public.settings;
create policy "settings: il proprietario inserisce" on public.settings
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "settings: il proprietario modifica" on public.settings;
create policy "settings: il proprietario modifica" on public.settings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "settings: il proprietario elimina" on public.settings;
create policy "settings: il proprietario elimina" on public.settings
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.settings to authenticated;

-- Richiamo automatico: una riga senza dati personali, leggibile senza accesso --

create table if not exists public.keepalive (
  id integer primary key
);

insert into public.keepalive (id) values (1) on conflict (id) do nothing;

alter table public.keepalive enable row level security;

drop policy if exists "keepalive: lettura libera" on public.keepalive;
create policy "keepalive: lettura libera" on public.keepalive
  for select to anon, authenticated using (true);

grant select on public.keepalive to anon, authenticated;

-- Foto di copertina caricate dall'utente --------------------------------------
-- Contenitore privato; ogni utente vede e scrive solo nella cartella col proprio id.

insert into storage.buckets (id, name, public)
values ('covers', 'covers', false)
on conflict (id) do update set public = false;

drop policy if exists "covers: il proprietario legge" on storage.objects;
create policy "covers: il proprietario legge" on storage.objects
  for select to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "covers: il proprietario inserisce" on storage.objects;
create policy "covers: il proprietario inserisce" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "covers: il proprietario modifica" on storage.objects;
create policy "covers: il proprietario modifica" on storage.objects
  for update to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "covers: il proprietario elimina" on storage.objects;
create policy "covers: il proprietario elimina" on storage.objects
  for delete to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- Impostazioni dell'app e amici ------------------------------------------------
-- Una sola riga: chi gestisce l'app e la chiave di Google Books, che vale per tutti gli utenti.
-- Il proprietario è l'account più vecchio del progetto. Su un progetto appena creato, senza
-- utenti, questa riga non viene inserita: rieseguire lo script dopo aver creato il primo utente.

create table if not exists public.app_settings (
  id               boolean primary key default true check (id),
  owner_id         uuid not null references auth.users (id),
  google_books_key text not null default ''
);

-- La chiave parte da quella che il proprietario aveva già salvato nella vecchia tabella settings,
-- che resta ma non è più usata.
insert into public.app_settings (id, owner_id, google_books_key)
select true, u.id, coalesce((select s.google_books_key from public.settings s where s.user_id = u.id), '')
from auth.users u
order by u.created_at
limit 1
on conflict (id) do nothing;

alter table public.app_settings enable row level security;

drop policy if exists "app_settings: tutti leggono" on public.app_settings;
create policy "app_settings: tutti leggono" on public.app_settings
  for select to authenticated using (true);

drop policy if exists "app_settings: il proprietario modifica" on public.app_settings;
create policy "app_settings: il proprietario modifica" on public.app_settings
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

grant select, update on public.app_settings to authenticated;

-- Le email che possono creare un account. Le vede e le modifica solo il proprietario.

create table if not exists public.invites (
  email      text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

alter table public.invites enable row level security;

drop policy if exists "invites: il proprietario legge" on public.invites;
create policy "invites: il proprietario legge" on public.invites
  for select to authenticated
  using (exists (select 1 from public.app_settings a where a.owner_id = auth.uid()));

drop policy if exists "invites: il proprietario invita" on public.invites;
create policy "invites: il proprietario invita" on public.invites
  for insert to authenticated
  with check (exists (select 1 from public.app_settings a where a.owner_id = auth.uid()));

drop policy if exists "invites: il proprietario toglie" on public.invites;
create policy "invites: il proprietario toglie" on public.invites
  for delete to authenticated
  using (exists (select 1 from public.app_settings a where a.owner_id = auth.uid()));

grant select, insert, delete on public.invites to authenticated;

-- Controllo delle registrazioni: Supabase chiama questa funzione prima di creare un utente
-- (Authentication → Hooks → Before User Created). Passa solo chi ha l'email nell'elenco.

create or replace function public.check_invite(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  candidate text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if exists (select 1 from public.invites i where i.email = candidate) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error',
    jsonb_build_object('http_code', 403, 'message', 'Questa email non è stata invitata.')
  );
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.check_invite(jsonb) to supabase_auth_admin;
revoke execute on function public.check_invite(jsonb) from authenticated, anon, public;

grant select on public.invites to supabase_auth_admin;
drop policy if exists "invites: il controllo delle registrazioni legge" on public.invites;
create policy "invites: il controllo delle registrazioni legge" on public.invites
  for select to supabase_auth_admin using (true);
