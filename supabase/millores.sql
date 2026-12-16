-- =============================================================
-- Room5 · Millores (llista d'espera, resultats, marques, avisos, activitat)
-- Es pot executar més d'un cop.
-- =============================================================

-- ---------- Reserva per a un usuari concret (la fan servir la reserva normal i la llista d'espera)
create or replace function book_session_for(p_user uuid, p_session uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_s sessions%rowtype;
  v_kind text;
  v_plan plans%rowtype;
  v_limit int;
  v_taken int;
  v_extra boolean := false;
  v_id uuid;
begin
  select * into v_s from sessions where id = p_session for update;   -- bloqueja per evitar overbooking
  if not found or v_s.cancelled then raise exception 'Aquesta classe no existeix o s''ha anul·lat'; end if;
  if v_s.starts_at <= now() then raise exception 'Aquesta classe ja ha començat'; end if;

  select count(*) into v_taken from bookings where session_id = p_session and status = 'reservada';
  if v_taken >= v_s.capacity then raise exception 'Classe plena (% places)', v_s.capacity; end if;

  if exists (select 1 from bookings where session_id = p_session and user_id = p_user and status <> 'cancel·lada') then
    raise exception 'Ja tens aquesta classe reservada';
  end if;

  select kind into v_kind from class_types where id = v_s.class_type_id;
  select pl.* into v_plan from profiles p left join plans pl on pl.id = p.plan_id where p.id = p_user;
  v_limit := case when v_kind = 'dirigida' then v_plan.guided_per_month else v_plan.open_per_month end;

  if v_plan.id is null or (v_limit is not null and used_this_month(p_user, v_kind, v_s.starts_at) >= v_limit) then
    update profiles set extra_credits = extra_credits - 1 where id = p_user and extra_credits > 0;
    if not found then
      raise exception 'No et queden sessions aquest mes. Pots comprar una sessió solta (12 €).';
    end if;
    v_extra := true;
  end if;

  insert into bookings (session_id, user_id, used_extra) values (p_session, p_user, v_extra) returning id into v_id;
  delete from waitlist where session_id = p_session and user_id = p_user;
  return v_id;
end $$;

-- ---------- Avisos dins l'app
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  body text not null,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);
alter table notifications enable row level security;
drop policy if exists "veig els meus avisos" on notifications;
create policy "veig els meus avisos" on notifications for select using (user_id = auth.uid());
drop policy if exists "marco els meus avisos" on notifications;
create policy "marco els meus avisos" on notifications for update using (user_id = auth.uid());

-- ---------- Llista d'espera
create table if not exists waitlist (
  session_id uuid not null references sessions(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
alter table waitlist enable row level security;
drop policy if exists "veig la meva espera" on waitlist;
create policy "veig la meva espera" on waitlist for select using (user_id = auth.uid() or is_staff());

create or replace function join_waitlist(p_session uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_s sessions%rowtype; v_pos int;
begin
  if auth.uid() is null then raise exception 'Has d''iniciar sessió'; end if;
  select * into v_s from sessions where id = p_session;
  if not found or v_s.cancelled or v_s.starts_at - now() < interval '1 hour' then
    raise exception 'La llista d''espera es tanca 1 hora abans de la classe';
  end if;
  if exists (select 1 from bookings where session_id = p_session and user_id = auth.uid() and status <> 'cancel·lada') then
    raise exception 'Ja tens aquesta classe reservada';
  end if;
  insert into waitlist (session_id, user_id) values (p_session, auth.uid()) on conflict do nothing;
  select count(*) into v_pos from waitlist where session_id = p_session
    and created_at <= (select created_at from waitlist where session_id = p_session and user_id = auth.uid());
  return v_pos;
end $$;

create or replace function leave_waitlist(p_session uuid) returns void
language sql security definer set search_path = public as $$
  delete from waitlist where session_id = p_session and user_id = auth.uid();
$$;

-- Quan queda una plaça lliure, entra el primer de la cua que tingui sessions disponibles
create or replace function promote_waitlist(p_session uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r record; v_s sessions%rowtype;
begin
  select * into v_s from sessions where id = p_session;
  if v_s.cancelled or v_s.starts_at - now() < interval '1 hour' then return; end if;
  for r in select user_id from waitlist where session_id = p_session order by created_at loop
    begin
      perform book_session_for(r.user_id, p_session);
      insert into notifications (user_id, body, link) values (r.user_id,
        'Has entrat a ' || (select name from class_types where id = v_s.class_type_id) || ' de ' ||
        to_char(v_s.starts_at at time zone 'Europe/Madrid', 'DD/MM "a les" HH24:MI') || ' des de la llista d''espera 🎉', '/');
      return;
    exception when others then
      if sqlerrm like 'Classe plena%' then return; end if;
      delete from waitlist where session_id = p_session and user_id = r.user_id;  -- sense sessions: el treiem
      insert into notifications (user_id, body) values (r.user_id,
        'S''ha alliberat una plaça però no et quedaven sessions aquest mes.');
    end;
  end loop;
end $$;

-- La reserva normal fa servir book_session_for
create or replace function book_session(p_session uuid) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Has d''iniciar sessió'; end if;
  return book_session_for(auth.uid(), p_session);
end $$;

-- Cancel·lar: gratis fins 1 h abans; després es perd la sessió. La plaça passa a la llista d'espera.
create or replace function cancel_booking(p_booking uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_b bookings%rowtype;
  v_start timestamptz;
  v_status text;
begin
  select * into v_b from bookings where id = p_booking and user_id = auth.uid() and status = 'reservada' for update;
  if not found then raise exception 'Reserva no trobada'; end if;
  select starts_at into v_start from sessions where id = v_b.session_id;
  if v_start <= now() then raise exception 'La classe ja ha començat'; end if;

  v_status := case when v_start - now() >= interval '1 hour' then 'cancel·lada' else 'perduda' end;
  update bookings set status = v_status, cancelled_at = now() where id = p_booking;
  if v_status = 'cancel·lada' and v_b.used_extra then
    update profiles set extra_credits = extra_credits + 1 where id = v_b.user_id;
  end if;
  perform promote_waitlist(v_b.session_id);
  return v_status;
end $$;

-- Staff: anul·la una classe i avisa els apuntats
create or replace function cancel_session(p_session uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_count int; v_s sessions%rowtype;
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  select * into v_s from sessions where id = p_session;
  update sessions set cancelled = true where id = p_session;
  update profiles p set extra_credits = extra_credits + 1
    from bookings b where b.session_id = p_session and b.status = 'reservada' and b.used_extra and p.id = b.user_id;
  insert into notifications (user_id, body)
    select b.user_id, 'S''ha anul·lat ' || coalesce(v_s.title, (select name from class_types where id = v_s.class_type_id)) || ' de ' ||
      to_char(v_s.starts_at at time zone 'Europe/Madrid', 'DD/MM "a les" HH24:MI') || '. Se t''ha tornat la sessió.'
    from bookings b where b.session_id = p_session and b.status = 'reservada';
  update bookings set status = 'cancel·lada', cancelled_at = now() where session_id = p_session and status = 'reservada';
  get diagnostics v_count = row_count;
  delete from waitlist where session_id = p_session;
  return v_count;
end $$;

-- Si el staff amplia places, entra gent de la cua
create or replace function on_session_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.capacity > old.capacity and not new.cancelled then perform promote_waitlist(new.id); end if;
  return new;
end $$;
drop trigger if exists session_capacity_up on sessions;
create trigger session_capacity_up after update of capacity on sessions
  for each row execute function on_session_capacity();

-- Places, gent en espera i la meva posició
drop function if exists session_counts(timestamptz, timestamptz);
create or replace function session_counts(p_from timestamptz, p_to timestamptz)
returns table (session_id uuid, booked int, waiting int, my_wait int)
language sql stable security definer set search_path = public as $$
  select s.id,
    (select count(*) from bookings b where b.session_id = s.id and b.status = 'reservada')::int,
    (select count(*) from waitlist w where w.session_id = s.id)::int,
    (select count(*) from waitlist w where w.session_id = s.id
       and w.created_at <= (select created_at from waitlist x where x.session_id = s.id and x.user_id = auth.uid()))::int
  from sessions s where s.starts_at >= p_from and s.starts_at < p_to;
$$;

-- Qui ve a una classe (només el nom de pila)
create or replace function session_people(p_session uuid) returns table (name text)
language sql stable security definer set search_path = public as $$
  select split_part(p.full_name, ' ', 1) from bookings b join profiles p on p.id = b.user_id
  where b.session_id = p_session and b.status = 'reservada' and auth.uid() is not null
  order by b.created_at;
$$;

-- ---------- Resultats del WOD
create table if not exists results (
  id uuid primary key default gen_random_uuid(),
  wod_id uuid not null references wods(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  score text not null,
  rx boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  unique (wod_id, user_id)
);
create table if not exists result_bumps (
  result_id uuid not null references results(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  primary key (result_id, user_id)
);
alter table results enable row level security;
alter table result_bumps enable row level security;
drop policy if exists "tothom veu resultats" on results;
create policy "tothom veu resultats" on results for select using (auth.uid() is not null);
drop policy if exists "apunto el meu resultat" on results;
create policy "apunto el meu resultat" on results for insert with check (user_id = auth.uid());
drop policy if exists "canvio el meu resultat" on results;
create policy "canvio el meu resultat" on results for update using (user_id = auth.uid());
drop policy if exists "esborro el meu resultat" on results;
create policy "esborro el meu resultat" on results for delete using (user_id = auth.uid() or is_staff());
drop policy if exists "tothom veu cops de puny" on result_bumps;
create policy "tothom veu cops de puny" on result_bumps for select using (auth.uid() is not null);
drop policy if exists "dono cops de puny" on result_bumps;
create policy "dono cops de puny" on result_bumps for insert with check (user_id = auth.uid());
drop policy if exists "trec cops de puny" on result_bumps;
create policy "trec cops de puny" on result_bumps for delete using (user_id = auth.uid());

-- Pissarra: resultats amb nom
create or replace function wod_board(p_wod uuid)
returns table (id uuid, user_id uuid, name text, score text, rx boolean, note text, bumps int, bumped boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.user_id, p.full_name, r.score, r.rx, r.note,
    (select count(*) from result_bumps x where x.result_id = r.id)::int,
    exists (select 1 from result_bumps x where x.result_id = r.id and x.user_id = auth.uid())
  from results r join profiles p on p.id = r.user_id
  where r.wod_id = p_wod and auth.uid() is not null
  order by r.rx desc, r.created_at;
$$;

-- ---------- Marques personals (PR)
create table if not exists prs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  exercise text not null,
  value numeric not null,
  unit text not null default 'kg' check (unit in ('kg','reps','temps')),
  day date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists prs_user_idx on prs (user_id, exercise, day desc);
alter table prs enable row level security;
drop policy if exists "les meves marques" on prs;
create policy "les meves marques" on prs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Activitat dels socis (només staff)
create or replace function member_activity()
returns table (id uuid, full_name text, phone text, plan_id text, last_visit timestamptz, last30 int, prev30 int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  return query
  select p.id, p.full_name, p.phone, p.plan_id,
    (select max(s.starts_at) from bookings b join sessions s on s.id = b.session_id
      where b.user_id = p.id and b.status = 'reservada' and s.starts_at <= now()),
    (select count(*) from bookings b join sessions s on s.id = b.session_id
      where b.user_id = p.id and b.status = 'reservada' and s.starts_at between now() - interval '30 days' and now())::int,
    (select count(*) from bookings b join sessions s on s.id = b.session_id
      where b.user_id = p.id and b.status = 'reservada' and s.starts_at between now() - interval '60 days' and now() - interval '30 days')::int
  from profiles p where p.active and p.role = 'soci';
end $$;

-- El soci pot posar el seu telèfon
drop policy if exists "edito el meu nom" on profiles;
create policy "edito el meu nom" on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from profiles where id = auth.uid())
              and plan_id is not distinct from (select plan_id from profiles where id = auth.uid())
              and extra_credits = (select extra_credits from profiles where id = auth.uid())
              and active = (select active from profiles where id = auth.uid()));

-- ---------- Tarifa Entrenador (0 €, tot il·limitat, no surt a les tarifes)
alter table plans add column if not exists public boolean not null default true;
insert into plans (id, name, price_cents, guided_per_month, open_per_month, sort, public)
values ('entrenador','Entrenador',0,null,null,9,false)
on conflict (id) do update set price_cents = 0, guided_per_month = null, open_per_month = null, public = false;
