-- =============================================================
-- Room5 · Base de dades (Supabase / Postgres)
-- Copia i enganxa aquest fitxer a Supabase > SQL Editor > Run.
-- =============================================================

-- ---------- Tarifes ----------
create table if not exists plans (
  id text primary key,
  name text not null,
  price_cents int not null,
  guided_per_month int,          -- null = il·limitat
  open_per_month int,            -- null = il·limitat
  sort int not null default 0,
  public boolean not null default true   -- false = no surt a les tarifes (Entrenador)
);

-- ---------- Perfils de socis i staff ----------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role text not null default 'soci' check (role in ('soci','staff')),
  plan_id text references plans(id),
  extra_credits int not null default 0,   -- sessions soltes comprades
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Quan algú es registra, li creem el perfil automàticament
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'staff');
$$;

-- ---------- Tipus de classe ----------
create table if not exists class_types (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('dirigida','lliure')),
  color text not null
);

-- ---------- Plantilla d'horari setmanal ----------
create table if not exists schedule_template (
  id serial primary key,
  weekday int not null check (weekday between 1 and 7), -- 1 = dilluns
  start_time time not null,
  end_time time not null,
  class_type_id text not null references class_types(id),
  space text not null default 'Principal',
  capacity int not null default 12
);

-- ---------- Sessions concretes (una per dia i hora) ----------
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  class_type_id text not null references class_types(id),
  space text not null default 'Principal',
  capacity int not null default 12,
  coach text,
  title text,                       -- nom especial (p. ex. "Room5 Hybrid Race")
  cancelled boolean not null default false
);
-- Només una classe activa per hora i espai (una d'anul·lada es pot substituir)
create unique index if not exists sessions_slot_active on sessions (starts_at, space) where not cancelled;
create index if not exists sessions_starts_idx on sessions (starts_at);

-- ---------- Reserves ----------
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  status text not null default 'reservada' check (status in ('reservada','cancel·lada','perduda')),
  used_extra boolean not null default false,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create unique index if not exists bookings_one_active
  on bookings (session_id, user_id) where status <> 'cancel·lada';

-- ---------- WOD ----------
create table if not exists wods (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  class_type_id text not null references class_types(id),
  title text not null,
  body text not null,
  unique (day, class_type_id)
);

-- =============================================================
-- Regles de reserva (s'executen al servidor, no es poden saltar)
-- =============================================================

-- Sessions gastades aquest mes per tipus (dirigida / lliure)
create or replace function used_this_month(p_user uuid, p_kind text, p_when timestamptz)
returns int language sql stable as $$
  select count(*)::int
  from bookings b
  join sessions s on s.id = b.session_id
  join class_types ct on ct.id = s.class_type_id
  where b.user_id = p_user
    and b.status in ('reservada','perduda')
    and not b.used_extra
    and ct.kind = p_kind
    and date_trunc('month', s.starts_at at time zone 'Europe/Madrid')
      = date_trunc('month', p_when at time zone 'Europe/Madrid');
$$;

create or replace function book_session(p_session uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_s sessions%rowtype;
  v_kind text;
  v_plan plans%rowtype;
  v_limit int;
  v_taken int;
  v_extra boolean := false;
  v_id uuid;
begin
  if v_user is null then raise exception 'Has d''iniciar sessió'; end if;

  select * into v_s from sessions where id = p_session for update;   -- bloqueja per evitar overbooking
  if not found or v_s.cancelled then raise exception 'Aquesta classe no existeix o s''ha anul·lat'; end if;
  if v_s.starts_at <= now() then raise exception 'Aquesta classe ja ha començat'; end if;

  select count(*) into v_taken from bookings where session_id = p_session and status = 'reservada';
  if v_taken >= v_s.capacity then raise exception 'Classe plena (% places)', v_s.capacity; end if;

  if exists (select 1 from bookings where session_id = p_session and user_id = v_user and status <> 'cancel·lada') then
    raise exception 'Ja tens aquesta classe reservada';
  end if;

  select kind into v_kind from class_types where id = v_s.class_type_id;
  select pl.* into v_plan from profiles p left join plans pl on pl.id = p.plan_id where p.id = v_user;
  v_limit := case when v_kind = 'dirigida' then v_plan.guided_per_month else v_plan.open_per_month end;

  if v_plan.id is null or (v_limit is not null and used_this_month(v_user, v_kind, v_s.starts_at) >= v_limit) then
    -- sense tarifa o sense sessions: fem servir una sessió solta si en té
    update profiles set extra_credits = extra_credits - 1
      where id = v_user and extra_credits > 0;
    if not found then
      raise exception 'No et queden sessions aquest mes. Pots comprar una sessió solta (12 €).';
    end if;
    v_extra := true;
  end if;

  insert into bookings (session_id, user_id, used_extra) values (p_session, v_user, v_extra)
  returning id into v_id;
  return v_id;
end $$;

-- Cancel·lar: gratis fins 1 h abans; després es perd la sessió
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
  return v_status;
end $$;

-- Staff: crea les sessions d'una setmana a partir de la plantilla
create or replace function generate_week(p_monday date) returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  insert into sessions (starts_at, ends_at, class_type_id, space, capacity)
  select ((p_monday + (t.weekday - 1)) + t.start_time) at time zone 'Europe/Madrid',
         ((p_monday + (t.weekday - 1)) + t.end_time) at time zone 'Europe/Madrid',
         t.class_type_id, t.space, t.capacity
  from schedule_template t
  where not exists (   -- no recrea el que ja hi és ni el que el staff ha anul·lat
    select 1 from sessions x
    where x.starts_at = ((p_monday + (t.weekday - 1)) + t.start_time) at time zone 'Europe/Madrid'
      and x.space = t.space);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Staff: anul·la una classe concreta (les reserves es tornen sense cost)
create or replace function cancel_session(p_session uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  update sessions set cancelled = true where id = p_session;
  update profiles p set extra_credits = extra_credits + 1
    from bookings b where b.session_id = p_session and b.status = 'reservada' and b.used_extra and p.id = b.user_id;
  update bookings set status = 'cancel·lada', cancelled_at = now()
    where session_id = p_session and status = 'reservada';
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Vista amb places ocupades (per a la pantalla de reserves)
create or replace view sessions_with_count with (security_invoker = true) as
  select s.*, ct.name as class_name, ct.kind, ct.color,
    (select count(*) from bookings b where b.session_id = s.id and b.status = 'reservada')::int as booked
  from sessions s join class_types ct on ct.id = s.class_type_id;

-- =============================================================
-- Seguretat (Row Level Security): cada soci només veu el seu
-- =============================================================
alter table plans enable row level security;
alter table profiles enable row level security;
alter table class_types enable row level security;
alter table schedule_template enable row level security;
alter table sessions enable row level security;
alter table bookings enable row level security;
alter table wods enable row level security;

create policy "tothom llegeix tarifes" on plans for select using (true);
create policy "tothom llegeix tipus" on class_types for select using (true);
create policy "tothom llegeix sessions" on sessions for select using (auth.uid() is not null);
create policy "tothom llegeix wods" on wods for select using (auth.uid() is not null);
create policy "staff llegeix plantilla" on schedule_template for select using (is_staff());

create policy "veig el meu perfil" on profiles for select using (id = auth.uid() or is_staff());
create policy "edito el meu nom" on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from profiles where id = auth.uid())
              and plan_id is not distinct from (select plan_id from profiles where id = auth.uid())
              and extra_credits = (select extra_credits from profiles where id = auth.uid()));
create policy "staff edita perfils" on profiles for update using (is_staff());

-- Les places ocupades es compten amb la funció; cada soci veu només les seves reserves
create policy "veig les meves reserves" on bookings for select using (user_id = auth.uid() or is_staff());

create policy "staff gestiona sessions" on sessions for all using (is_staff()) with check (is_staff());
create policy "staff gestiona wods" on wods for all using (is_staff()) with check (is_staff());
create policy "staff gestiona plantilla" on schedule_template for all using (is_staff()) with check (is_staff());

-- Comptador de places visible per a tothom sense exposar qui ha reservat
create or replace function session_counts(p_from timestamptz, p_to timestamptz)
returns table (session_id uuid, booked int)
language sql stable security definer set search_path = public as $$
  select s.id, (select count(*) from bookings b where b.session_id = s.id and b.status = 'reservada')::int
  from sessions s where s.starts_at >= p_from and s.starts_at < p_to;
$$;
