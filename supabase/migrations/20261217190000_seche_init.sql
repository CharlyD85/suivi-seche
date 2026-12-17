-- Suivi sèche : programme hebdo, coches des séances, pesées, notifications push
create schema if not exists seche;
grant usage on schema seche to authenticated, service_role;

-- 1. Programmes (écrits chaque lundi par la tâche planifiée Claude)
create table seche.plans (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_id text not null,                       -- ISO « 2026-W51 »
  cycle int not null default 1,
  week int not null,
  phase text,
  goal text,
  start_date date not null,                    -- lundi
  steps_goal int,
  sessions jsonb not null default '[]'::jsonb, -- [{id,day,title,kind,duration,note,exercises:[{name,prescription,easier,harder}]}]
  tips jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_id)
);
alter table seche.plans enable row level security;
create policy plans_select_own on seche.plans for select to authenticated using (user_id = (select auth.uid()));
grant select on seche.plans to authenticated;

-- 2. Suivi de la semaine (coches, ressenti, remarques)
create table seche.logs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_id text not null,
  sessions jsonb not null default '{}'::jsonb, -- {lun:{status,feel,note}, …}
  comment text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, week_id)
);
alter table seche.logs enable row level security;
create policy logs_select_own on seche.logs for select to authenticated using (user_id = (select auth.uid()));
create policy logs_insert_own on seche.logs for insert to authenticated with check (user_id = (select auth.uid()));
create policy logs_update_own on seche.logs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on seche.logs to authenticated;

-- 3. Pesées
create table seche.weights (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  kg numeric(5,1) not null check (kg between 30 and 250),
  waist numeric(5,1) check (waist between 40 and 200),
  fat_pct numeric(4,1),
  muscle_kg numeric(4,1),
  source text not null default 'manuel' check (source in ('manuel','garmin')),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);
alter table seche.weights enable row level security;
create policy weights_select_own on seche.weights for select to authenticated using (user_id = (select auth.uid()));
create policy weights_insert_own on seche.weights for insert to authenticated with check (user_id = (select auth.uid()));
create policy weights_update_own on seche.weights for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy weights_delete_own on seche.weights for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on seche.weights to authenticated;

-- 4. Notifications push
create table seche.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
create index seche_push_subscriptions_user_id_idx on seche.push_subscriptions(user_id);
alter table seche.push_subscriptions enable row level security;
create policy push_subscriptions_select_own on seche.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
grant select on seche.push_subscriptions to authenticated;

create table seche.notification_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  new_plan boolean not null default true,        -- lundi : nouveau programme
  session_reminder boolean not null default true,-- rappel si la séance du jour n'est pas cochée
  reminder_hour int not null default 18 check (reminder_hour between 6 and 22),
  weigh_reminder boolean not null default true,  -- lundi et jeudi 7 h si pas de pesée récente
  updated_at timestamptz not null default now()
);
alter table seche.notification_settings enable row level security;
create policy notification_settings_select_own on seche.notification_settings for select to authenticated using (user_id = (select auth.uid()));
create policy notification_settings_insert_own on seche.notification_settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy notification_settings_update_own on seche.notification_settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on seche.notification_settings to authenticated;

grant all on all tables in schema seche to service_role;

create or replace function seche.push_subscribe(_endpoint text, _p256dh text, _auth text, _user_agent text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Non authentifié'; end if;
  insert into seche.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), _endpoint, _p256dh, _auth, _user_agent)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end $$;

create or replace function seche.push_unsubscribe(_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from seche.push_subscriptions where endpoint = _endpoint and user_id = auth.uid();
$$;
revoke execute on function seche.push_subscribe(text, text, text, text) from public, anon;
revoke execute on function seche.push_unsubscribe(text) from public, anon;
grant execute on function seche.push_subscribe(text, text, text, text) to authenticated;
grant execute on function seche.push_unsubscribe(text) to authenticated;

-- Secrets : secret partagé base -> Edge Function ; clés VAPID créées par la fonction au premier appel
select vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'seche_push_hook_secret',
  'Secret partagé entre la base Suivi sèche et la fonction seche-push')
where not exists (select 1 from vault.secrets where name = 'seche_push_hook_secret');

create or replace function seche.push_config()
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'hook_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'seche_push_hook_secret'),
    'vapid_public', (select decrypted_secret from vault.decrypted_secrets where name = 'seche_vapid_public'),
    'vapid_private_jwk', (select decrypted_secret from vault.decrypted_secrets where name = 'seche_vapid_private_jwk')
  );
$$;

create or replace function seche.push_store_vapid(_public text, _private_jwk text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from vault.secrets where name = 'seche_vapid_public') then return; end if;
  perform vault.create_secret(_public, 'seche_vapid_public', 'Clé publique VAPID Suivi sèche');
  perform vault.create_secret(_private_jwk, 'seche_vapid_private_jwk', 'Clé privée VAPID Suivi sèche (JWK)');
end $$;
revoke execute on function seche.push_config() from public, anon, authenticated;
revoke execute on function seche.push_store_vapid(text, text) from public, anon, authenticated;
grant execute on function seche.push_config() to service_role;
grant execute on function seche.push_store_vapid(text, text) to service_role;

-- Envoi (asynchrone, via pg_net) ; ne bloque jamais l'écriture qui l'a déclenché
create or replace function seche.push_notify(_user_id uuid, _kind text, _title text, _body text, _url text default '/')
returns void language plpgsql security definer set search_path = '' as $$
declare _ok boolean; _secret text;
begin
  select coalesce(case _kind
      when 'new_plan' then s.new_plan
      when 'session_reminder' then s.session_reminder
      when 'weigh_reminder' then s.weigh_reminder
    end, true)
  into _ok
  from (select 1) x left join seche.notification_settings s on s.user_id = _user_id;
  if not coalesce(_ok, true) then return; end if;
  if not exists (select 1 from seche.push_subscriptions where user_id = _user_id) then return; end if;

  select decrypted_secret into _secret from vault.decrypted_secrets where name = 'seche_push_hook_secret';
  perform net.http_post(
    url := 'https://tmddejyguorsownsdjya.supabase.co/functions/v1/seche-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', _secret),
    body := jsonb_build_object('user_ids', jsonb_build_array(_user_id), 'kind', _kind, 'title', _title, 'body', _body, 'url', _url)
  );
exception when others then
  raise warning 'seche.push_notify a échoué : %', sqlerrm;
end $$;
revoke execute on function seche.push_notify(uuid, text, text, text, text) from public, anon, authenticated;

-- Nouveau programme publié
create or replace function seche.notify_new_plan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform seche.push_notify(new.user_id, 'new_plan',
    '🏋️ Semaine ' || new.week || ' prête',
    coalesce(new.phase || ' — ', '') || coalesce(new.goal, 'Ton nouveau programme est en ligne.'), '/');
  return new;
end $$;
create trigger plans_push after insert on seche.plans for each row execute function seche.notify_new_plan();
revoke execute on function seche.notify_new_plan() from public, anon, authenticated;

-- Rappels horaires (appelé par pg_cron toutes les heures)
create or replace function seche.send_reminders()
returns void language plpgsql security definer set search_path = '' as $$
declare
  _now timestamp := now() at time zone 'Europe/Brussels';
  _today date := _now::date;
  _hour int := extract(hour from _now);
  _sid text := (array['dim','lun','mar','mer','jeu','ven','sam'])[extract(dow from _now)::int + 1];
  r record; _sess jsonb; _status text;
begin
  for r in
    select distinct ps.user_id, coalesce(s.session_reminder, true) sr, coalesce(s.reminder_hour, 18) rh,
           coalesce(s.weigh_reminder, true) wr
    from seche.push_subscriptions ps left join seche.notification_settings s on s.user_id = ps.user_id
  loop
    -- Séance du jour pas encore cochée
    if r.sr and _hour = r.rh then
      select x into _sess
      from seche.plans p, jsonb_array_elements(p.sessions) x
      where p.user_id = r.user_id and _today >= p.start_date and _today < p.start_date + 7 and x->>'id' = _sid
      limit 1;
      if _sess is not null and coalesce(_sess->>'kind', '') <> 'repos' then
        select l.sessions->_sid->>'status' into _status
        from seche.logs l join seche.plans p on p.user_id = l.user_id and p.week_id = l.week_id
        where l.user_id = r.user_id and _today >= p.start_date and _today < p.start_date + 7;
        if coalesce(_status, '') = '' then
          perform seche.push_notify(r.user_id, 'session_reminder',
            '💪 ' || coalesce(_sess->>'title', 'Séance du jour'),
            coalesce(_sess->>'duration' || ' — ', '') || 'Pas encore cochée aujourd''hui. Tu t''y mets ?', '/');
        end if;
      end if;
    end if;
    -- Pesée : lundi et jeudi à 7 h si rien depuis 2 jours
    if r.wr and _hour = 7 and extract(isodow from _now) in (1, 4)
       and not exists (select 1 from seche.weights w where w.user_id = r.user_id and w.date >= _today - 2) then
      perform seche.push_notify(r.user_id, 'weigh_reminder', '⚖️ Pesée du matin',
        'Monte sur la balance avant le petit-déjeuner, puis note ton poids (ou importe Garmin).', '/#poids');
    end if;
  end loop;
end $$;
revoke execute on function seche.send_reminders() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('seche-reminders', '0 * * * *', 'select seche.send_reminders()');
