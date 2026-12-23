-- Alerts sent by the server (functions/push-alerts), so they arrive with the app closed.

-- One row per phone or browser. Written through push_register() only.
create table if not exists public.push_devices (
  endpoint   text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  paused     boolean not null default false,
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now()
);
create index if not exists push_devices_user on public.push_devices (user_id);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;
grant select (endpoint, user_id, paused), update (paused), delete on public.push_devices to authenticated;
create policy "own devices: read"   on public.push_devices for select to authenticated using (user_id = (select auth.uid()));
create policy "own devices: pause"  on public.push_devices for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own devices: remove" on public.push_devices for delete to authenticated using (user_id = (select auth.uid()));

-- Who gets server alerts. Add a row to include someone; everyone else keeps the
-- old alerts. Rows are added by hand, never here: this repo is public.
create table if not exists public.push_allowed (user_id uuid primary key references auth.users (id) on delete cascade);
alter table public.push_allowed enable row level security;
revoke all on public.push_allowed from anon, authenticated;

-- Registers the phone someone is signed in on. A phone belongs to whoever signed
-- in last. p_old is its previous address, which the old alert job used.
create or replace function public.push_register(p_endpoint text, p_p256dh text, p_auth text, p_paused boolean default false, p_old text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.push_allowed where user_id = v_uid) then raise exception 'not switched on for this account'; end if;
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
     or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'not a push address';
  end if;
  insert into public.push_devices as d (endpoint, user_id, p256dh, auth, paused)
  values (p_endpoint, v_uid, p_p256dh, p_auth, coalesce(p_paused, false))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, paused = excluded.paused, seen_at = now();
  delete from public.push_subscriptions where user_id = v_uid::text and endpoint in (p_old, p_endpoint);
  delete from public.push_devices where user_id = v_uid and endpoint not in
    (select endpoint from public.push_devices where user_id = v_uid order by seen_at desc limit 10);
end $$;
revoke all on function public.push_register(text, text, text, boolean, text) from public, anon;
grant execute on function public.push_register(text, text, text, boolean, text) to authenticated;

-- Today's racecards, so the job reads the feed twice an hour and not every run.
create table if not exists public.push_cards (day date primary key, fetched_at timestamptz not null default now(), races jsonb not null);
alter table public.push_cards enable row level security;
revoke all on public.push_cards from anon, authenticated;

-- The signing key is made by the function on first use and lives only in Vault.
create or replace function public.push_vapid_get()
returns text language sql stable security definer set search_path to '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_vapid_key' limit 1;
$$;
create or replace function public.push_vapid_init(p_key text)
returns text language plpgsql security definer set search_path to '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('push_vapid_key'));
  if public.push_vapid_get() is null then
    perform vault.create_secret(p_key, 'push_vapid_key', 'Signs phone alerts (functions/push-alerts)');
  end if;
  return public.push_vapid_get();
end $$;
revoke all on function public.push_vapid_get() from public, anon, authenticated;
revoke all on function public.push_vapid_init(text) from public, anon, authenticated;
grant execute on function public.push_vapid_get() to service_role;
grant execute on function public.push_vapid_init(text) to service_role;
