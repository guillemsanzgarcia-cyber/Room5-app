-- Room5: tot en un (schema + dades + millores). Enganxa-ho a Supabase > SQL Editor > Run.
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

-- Dades inicials de Room5. Executa després de schema.sql.
insert into plans (id, name, price_cents, guided_per_month, open_per_month, sort) values
  ('casual-estudiant','Casual Estudiant',5700, 9, 4, 1),
  ('casual','Casual',6900, 9, 4, 2),
  ('regular','Regular',7800, 13, 4, 3),
  ('fiera','Fiera',8800, 20, null, 4),
  ('infinity','Infinity',9300, null, null, 5)
on conflict (id) do update set name = excluded.name, price_cents = excluded.price_cents,
  guided_per_month = excluded.guided_per_month, open_per_month = excluded.open_per_month;

insert into class_types (id, name, kind, color) values
  ('wod','WOD','dirigida','#2F7BC4'),
  ('hybrid','Hybrid','dirigida','#E0B100'),
  ('core','Core & Mobility','dirigida','#8A5CC8'),
  ('funcional','Functional Strength','dirigida','#66AD38'),
  ('haltero','Halterofília','dirigida','#E2552B'),
  ('teamwod','Team WOD','dirigida','#D42A33'),
  ('open','Open Box','lliure','#8B95A5'),
  ('event','Esdeveniment','dirigida','#0D1B2E')
on conflict (id) do update set name = excluded.name, kind = excluded.kind, color = excluded.color;

-- HORARI (generat amb: npm run seed)
delete from schedule_template;
insert into schedule_template (weekday, start_time, end_time, class_type_id, space, capacity) values
  (1,'07:00','08:00','wod','Principal',12),
  (1,'07:00','07:30','open','Open Box',10),
  (1,'07:30','08:00','open','Open Box',10),
  (1,'08:00','08:30','open','Open Box',10),
  (1,'08:30','09:00','open','Open Box',10),
  (1,'09:00','10:00','core','Principal',12),
  (1,'09:00','09:30','open','Open Box',10),
  (1,'09:30','10:00','open','Open Box',10),
  (1,'10:00','11:00','wod','Principal',12),
  (1,'10:00','10:30','open','Open Box',10),
  (1,'10:30','11:00','open','Open Box',10),
  (1,'11:00','11:30','open','Open Box',10),
  (1,'11:30','12:00','open','Open Box',10),
  (1,'12:00','12:30','open','Open Box',10),
  (1,'12:30','13:00','open','Open Box',10),
  (1,'13:00','13:30','open','Open Box',10),
  (1,'13:15','14:15','hybrid','Principal',12),
  (1,'13:30','14:00','open','Open Box',10),
  (1,'14:00','14:30','open','Open Box',10),
  (1,'14:30','15:00','open','Open Box',10),
  (1,'15:00','15:30','open','Open Box',10),
  (1,'15:15','16:15','wod','Principal',12),
  (1,'15:30','16:00','open','Open Box',10),
  (1,'16:00','16:30','open','Open Box',10),
  (1,'16:30','17:30','wod','Pista B',12),
  (1,'16:30','17:00','open','Open Box',10),
  (1,'17:00','18:00','wod','Pista A',12),
  (1,'17:00','17:30','open','Open Box',10),
  (1,'17:30','18:30','core','Pista B',12),
  (1,'17:30','18:00','open','Open Box',10),
  (1,'18:00','19:00','hybrid','Pista A',12),
  (1,'18:00','18:30','open','Open Box',10),
  (1,'18:30','19:30','wod','Pista B',12),
  (1,'18:30','19:00','open','Open Box',10),
  (1,'19:00','20:00','funcional','Pista A',12),
  (1,'19:00','19:30','open','Open Box',10),
  (1,'19:30','20:30','hybrid','Pista B',12),
  (1,'19:30','20:00','open','Open Box',10),
  (1,'20:00','21:00','wod','Pista A',12),
  (1,'20:00','20:30','open','Open Box',10),
  (1,'20:30','21:00','open','Open Box',10),
  (2,'07:00','08:00','wod','Principal',12),
  (2,'07:00','07:30','open','Open Box',10),
  (2,'07:30','08:00','open','Open Box',10),
  (2,'08:00','08:30','open','Open Box',10),
  (2,'08:30','09:00','open','Open Box',10),
  (2,'09:00','09:30','open','Open Box',10),
  (2,'09:30','10:30','wod','Principal',12),
  (2,'09:30','10:00','open','Open Box',10),
  (2,'10:00','10:30','open','Open Box',10),
  (2,'10:30','11:00','open','Open Box',10),
  (2,'11:00','11:30','open','Open Box',10),
  (2,'11:30','12:00','open','Open Box',10),
  (2,'12:00','12:30','open','Open Box',10),
  (2,'12:30','13:00','open','Open Box',10),
  (2,'13:00','13:30','open','Open Box',10),
  (2,'13:15','14:15','wod','Principal',12),
  (2,'13:30','14:00','open','Open Box',10),
  (2,'14:00','14:30','open','Open Box',10),
  (2,'14:30','15:00','open','Open Box',10),
  (2,'15:00','15:30','open','Open Box',10),
  (2,'15:15','16:15','wod','Principal',12),
  (2,'15:30','16:00','open','Open Box',10),
  (2,'16:00','16:30','open','Open Box',10),
  (2,'16:30','17:30','wod','Pista B',12),
  (2,'16:30','17:00','open','Open Box',10),
  (2,'17:00','18:00','hybrid','Pista A',12),
  (2,'17:00','17:30','open','Open Box',10),
  (2,'17:30','18:30','wod','Pista B',12),
  (2,'17:30','18:00','open','Open Box',10),
  (2,'18:00','19:00','haltero','Pista A',12),
  (2,'18:00','18:30','open','Open Box',10),
  (2,'18:30','19:30','hybrid','Pista B',12),
  (2,'18:30','19:00','open','Open Box',10),
  (2,'19:00','20:00','wod','Pista A',12),
  (2,'19:00','19:30','open','Open Box',10),
  (2,'19:30','20:30','funcional','Pista B',12),
  (2,'19:30','20:00','open','Open Box',10),
  (2,'20:00','21:00','wod','Pista A',12),
  (2,'20:00','20:30','open','Open Box',10),
  (2,'20:30','21:00','open','Open Box',10),
  (3,'07:00','08:00','wod','Principal',12),
  (3,'07:00','07:30','open','Open Box',10),
  (3,'07:30','08:00','open','Open Box',10),
  (3,'08:00','08:30','open','Open Box',10),
  (3,'08:30','09:00','open','Open Box',10),
  (3,'09:00','10:00','wod','Principal',12),
  (3,'09:00','09:30','open','Open Box',10),
  (3,'09:30','10:00','open','Open Box',10),
  (3,'10:00','11:00','hybrid','Principal',12),
  (3,'10:00','10:30','open','Open Box',10),
  (3,'10:30','11:00','open','Open Box',10),
  (3,'11:00','11:30','open','Open Box',10),
  (3,'11:30','12:00','open','Open Box',10),
  (3,'12:00','12:30','open','Open Box',10),
  (3,'12:30','13:00','open','Open Box',10),
  (3,'13:00','13:30','open','Open Box',10),
  (3,'13:15','14:15','wod','Principal',12),
  (3,'13:30','14:00','open','Open Box',10),
  (3,'14:00','14:30','open','Open Box',10),
  (3,'14:30','15:00','open','Open Box',10),
  (3,'15:00','15:30','open','Open Box',10),
  (3,'15:15','16:15','wod','Principal',12),
  (3,'15:30','16:00','open','Open Box',10),
  (3,'16:00','16:30','open','Open Box',10),
  (3,'16:30','17:30','funcional','Pista B',12),
  (3,'16:30','17:00','open','Open Box',10),
  (3,'17:00','18:00','wod','Pista A',12),
  (3,'17:00','17:30','open','Open Box',10),
  (3,'17:30','18:30','wod','Pista B',12),
  (3,'17:30','18:00','open','Open Box',10),
  (3,'18:00','19:00','hybrid','Pista A',12),
  (3,'18:00','18:30','open','Open Box',10),
  (3,'18:30','19:30','wod','Pista B',12),
  (3,'18:30','19:00','open','Open Box',10),
  (3,'19:00','20:00','wod','Pista A',12),
  (3,'19:00','19:30','open','Open Box',10),
  (3,'19:30','20:30','hybrid','Pista B',12),
  (3,'19:30','20:00','open','Open Box',10),
  (3,'20:00','21:00','wod','Pista A',12),
  (3,'20:00','20:30','open','Open Box',10),
  (3,'20:30','21:00','open','Open Box',10),
  (4,'07:00','08:00','hybrid','Principal',12),
  (4,'07:00','07:30','open','Open Box',10),
  (4,'07:30','08:00','open','Open Box',10),
  (4,'08:00','08:30','open','Open Box',10),
  (4,'08:30','09:00','open','Open Box',10),
  (4,'09:00','09:30','open','Open Box',10),
  (4,'09:30','10:30','haltero','Principal',12),
  (4,'09:30','10:00','open','Open Box',10),
  (4,'10:00','10:30','open','Open Box',10),
  (4,'10:30','11:30','wod','Principal',12),
  (4,'10:30','11:00','open','Open Box',10),
  (4,'11:00','11:30','open','Open Box',10),
  (4,'11:30','12:00','open','Open Box',10),
  (4,'12:00','12:30','open','Open Box',10),
  (4,'12:30','13:00','open','Open Box',10),
  (4,'13:00','13:30','open','Open Box',10),
  (4,'13:15','14:15','funcional','Principal',12),
  (4,'13:30','14:00','open','Open Box',10),
  (4,'14:00','14:30','open','Open Box',10),
  (4,'14:30','15:00','open','Open Box',10),
  (4,'15:00','15:30','open','Open Box',10),
  (4,'15:15','16:15','wod','Principal',12),
  (4,'15:30','16:00','open','Open Box',10),
  (4,'16:00','16:30','open','Open Box',10),
  (4,'16:30','17:30','wod','Pista B',12),
  (4,'16:30','17:00','open','Open Box',10),
  (4,'17:00','18:00','funcional','Pista A',12),
  (4,'17:00','17:30','open','Open Box',10),
  (4,'17:30','18:30','wod','Pista B',12),
  (4,'17:30','18:00','open','Open Box',10),
  (4,'18:00','19:00','wod','Pista A',12),
  (4,'18:00','18:30','open','Open Box',10),
  (4,'18:30','19:30','haltero','Pista B',12),
  (4,'18:30','19:00','open','Open Box',10),
  (4,'19:00','20:00','core','Pista A',12),
  (4,'19:00','19:30','open','Open Box',10),
  (4,'19:30','20:30','wod','Pista B',12),
  (4,'19:30','20:00','open','Open Box',10),
  (4,'20:00','21:00','hybrid','Pista A',12),
  (4,'20:00','20:30','open','Open Box',10),
  (4,'20:30','21:00','open','Open Box',10),
  (5,'07:00','08:00','wod','Principal',12),
  (5,'07:00','07:30','open','Open Box',10),
  (5,'07:30','08:00','open','Open Box',10),
  (5,'08:00','08:30','open','Open Box',10),
  (5,'08:30','09:00','open','Open Box',10),
  (5,'09:00','10:00','funcional','Principal',12),
  (5,'09:00','09:30','open','Open Box',10),
  (5,'09:30','10:00','open','Open Box',10),
  (5,'10:00','11:00','wod','Principal',12),
  (5,'10:00','10:30','open','Open Box',10),
  (5,'10:30','11:00','open','Open Box',10),
  (5,'11:00','11:30','open','Open Box',10),
  (5,'11:30','12:00','open','Open Box',10),
  (5,'12:00','12:30','open','Open Box',10),
  (5,'12:30','13:00','open','Open Box',10),
  (5,'13:00','13:30','open','Open Box',10),
  (5,'13:15','14:15','wod','Principal',12),
  (5,'13:30','14:00','open','Open Box',10),
  (5,'14:00','14:30','open','Open Box',10),
  (5,'14:30','15:00','open','Open Box',10),
  (5,'15:00','15:30','open','Open Box',10),
  (5,'15:15','16:15','wod','Principal',12),
  (5,'15:30','16:00','open','Open Box',10),
  (5,'16:00','16:30','open','Open Box',10),
  (5,'16:30','17:30','hybrid','Principal',12),
  (5,'16:30','17:00','open','Open Box',10),
  (5,'17:00','17:30','open','Open Box',10),
  (5,'17:30','18:30','funcional','Principal',12),
  (5,'17:30','18:00','open','Open Box',10),
  (5,'18:00','18:30','open','Open Box',10),
  (5,'18:30','19:30','wod','Principal',12),
  (5,'18:30','19:00','open','Open Box',10),
  (5,'19:00','19:30','open','Open Box',10),
  (6,'09:00','09:30','open','Open Box',10),
  (6,'09:30','10:30','teamwod','Principal',20),
  (6,'09:30','10:00','open','Open Box',10),
  (6,'10:00','10:30','open','Open Box',10),
  (6,'10:30','11:30','teamwod','Principal',20),
  (6,'10:30','11:00','open','Open Box',10),
  (6,'11:00','11:30','open','Open Box',10),
  (6,'11:30','12:00','open','Open Box',10);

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

-- =============================================================
-- Room5 · Apartat Entrenador (passar llista, apuntar socis, altes, fitxar)
-- Es pot executar més d'un cop sense problema.
-- =============================================================

-- Assistència: null = sense marcar, true = ha vingut, false = no ha vingut
alter table bookings add column if not exists attended boolean;

-- Correu al perfil (per buscar socis)
alter table profiles add column if not exists email text;
update profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;

-- ---------- Altes: el staff deixa preparat el soci abans que entri ----------
create table if not exists invites (
  email text primary key,
  full_name text not null,
  phone text,
  plan_id text references plans(id),
  created_at timestamptz not null default now()
);
alter table invites enable row level security;
drop policy if exists "staff gestiona altes" on invites;
create policy "staff gestiona altes" on invites for all using (is_staff()) with check (is_staff());

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_inv invites%rowtype;
begin
  select * into v_inv from invites where lower(email) = lower(new.email);
  insert into profiles (id, full_name, email, phone, plan_id)
  values (new.id,
          coalesce(v_inv.full_name, new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          new.email, v_inv.phone, v_inv.plan_id)
  on conflict (id) do nothing;
  delete from invites where lower(email) = lower(new.email);
  return new;
end $$;

-- ---------- Fitxar (entrada i sortida del staff) ----------
create table if not exists clock_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  in_at timestamptz not null default now(),
  out_at timestamptz
);
alter table clock_ins enable row level security;
drop policy if exists "staff veu fitxatges" on clock_ins;
create policy "staff veu fitxatges" on clock_ins for select using (is_staff());
drop policy if exists "fitxo jo" on clock_ins;
create policy "fitxo jo" on clock_ins for insert with check (user_id = auth.uid() and is_staff());
drop policy if exists "tanco el meu fitxatge" on clock_ins;
create policy "tanco el meu fitxatge" on clock_ins for update using (user_id = auth.uid() and is_staff());

-- Els socis de baixa no poden reservar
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
  select * into v_s from sessions where id = p_session for update;
  if not found or v_s.cancelled then raise exception 'Aquesta classe no existeix o s''ha anul·lat'; end if;
  if v_s.starts_at <= now() then raise exception 'Aquesta classe ja ha començat'; end if;
  if exists (select 1 from profiles where id = p_user and not active) then
    raise exception 'El compte està de baixa. Parla amb el staff.';
  end if;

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

-- ---------- El staff apunta un soci (també si la classe ja ha començat o és plena) ----------
create or replace function staff_add(p_user uuid, p_session uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_s sessions%rowtype;
  v_kind text;
  v_plan plans%rowtype;
  v_limit int;
  v_extra boolean := false;
  v_id uuid;
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  select * into v_s from sessions where id = p_session;
  if not found or v_s.cancelled then raise exception 'Aquesta classe no existeix o s''ha anul·lat'; end if;
  if exists (select 1 from bookings where session_id = p_session and user_id = p_user and status <> 'cancel·lada') then
    raise exception 'Ja està apuntat';
  end if;
  select kind into v_kind from class_types where id = v_s.class_type_id;
  select pl.* into v_plan from profiles p left join plans pl on pl.id = p.plan_id where p.id = p_user;
  v_limit := case when v_kind = 'dirigida' then v_plan.guided_per_month else v_plan.open_per_month end;
  if v_plan.id is null or (v_limit is not null and used_this_month(p_user, v_kind, v_s.starts_at) >= v_limit) then
    update profiles set extra_credits = extra_credits - 1 where id = p_user and extra_credits > 0;
    if not found then
      raise exception 'No li queden sessions aquest mes. Afegeix-li una sessió solta a Socis.';
    end if;
    v_extra := true;
  end if;
  insert into bookings (session_id, user_id, used_extra, attended)
  values (p_session, p_user, v_extra, case when v_s.starts_at <= now() then true end)
  returning id into v_id;
  delete from waitlist where session_id = p_session and user_id = p_user;
  return v_id;
end $$;

-- El staff treu un soci: se li torna la sessió
create or replace function staff_remove(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_b bookings%rowtype; v_start timestamptz;
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  select * into v_b from bookings where id = p_booking and status <> 'cancel·lada' for update;
  if not found then raise exception 'Reserva no trobada'; end if;
  update bookings set status = 'cancel·lada', cancelled_at = now() where id = p_booking;
  if v_b.used_extra then update profiles set extra_credits = extra_credits + 1 where id = v_b.user_id; end if;
  select starts_at into v_start from sessions where id = v_b.session_id;
  if v_start > now() then perform promote_waitlist(v_b.session_id); end if;
end $$;

-- Passar llista
create or replace function staff_mark(p_booking uuid, p_attended boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  update bookings set attended = p_attended where id = p_booking;
end $$;

-- Llista de la classe per al staff
create or replace function class_roster(p_session uuid)
returns table (booking_id uuid, user_id uuid, full_name text, plan_name text, attended boolean, used_extra boolean)
language sql stable security definer set search_path = public as $$
  select b.id, p.id, p.full_name, pl.name, b.attended, b.used_extra
  from bookings b join profiles p on p.id = b.user_id left join plans pl on pl.id = p.plan_id
  where b.session_id = p_session and b.status <> 'cancel·lada' and is_staff()
  order by p.full_name;
$$;

-- =============================================================
-- Room5 · Cobros i caixa (fase 2)
-- Es pot executar més d'un cop sense problema.
-- =============================================================

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,   -- null = venda sense soci
  amount_cents int not null check (amount_cents >= 0),
  method text not null check (method in ('efectiu','bizum','targeta','domiciliacio','transferencia')),
  concept text not null check (concept in ('quota','sessio_solta','personal','botiga','altres')),
  period date,                      -- per a les quotes: primer dia del mes
  qty int not null default 1,
  status text not null default 'pagat' check (status in ('pagat','pendent','fallat','anul·lat')),
  note text,
  stripe_id text,
  created_by uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists payments_created_idx on payments (created_at);
create index if not exists payments_user_idx on payments (user_id, period);
-- Una sola quota pagada per soci i mes
create unique index if not exists payments_one_quota
  on payments (user_id, period) where concept = 'quota' and status = 'pagat';

alter table payments enable row level security;
drop policy if exists "veig els meus pagaments" on payments;
create policy "veig els meus pagaments" on payments for select using (user_id = auth.uid() or is_staff());
drop policy if exists "staff gestiona pagaments" on payments;
create policy "staff gestiona pagaments" on payments for all using (is_staff()) with check (is_staff());

-- Descomptes d'un mes (promo «porta un amic»: 50 % per als dos)
create table if not exists discounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  period date not null,
  pct int not null check (pct between 1 and 100),
  reason text not null,
  created_at timestamptz not null default now(),
  unique (user_id, period)
);
alter table discounts enable row level security;
drop policy if exists "veig els meus descomptes" on discounts;
create policy "veig els meus descomptes" on discounts for select using (user_id = auth.uid() or is_staff());
drop policy if exists "staff gestiona descomptes" on discounts;
create policy "staff gestiona descomptes" on discounts for all using (is_staff()) with check (is_staff());

-- Vendre sessions soltes: cobra i suma les sessions al soci a la vegada
create or replace function sell_sessions(p_user uuid, p_qty int, p_method text, p_unit_cents int default 1200)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  if p_qty < 1 or p_qty > 50 then raise exception 'Quantitat no vàlida'; end if;
  insert into payments (user_id, amount_cents, method, concept, qty)
  values (p_user, p_qty * p_unit_cents, p_method, 'sessio_solta', p_qty) returning id into v_id;
  update profiles set extra_credits = extra_credits + p_qty where id = p_user;
  return v_id;
end $$;

-- Anul·lar un cobrament (si eren sessions soltes, es treuen)
create or replace function void_payment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v payments%rowtype;
begin
  if not is_staff() then raise exception 'Només staff'; end if;
  select * into v from payments where id = p_id and status = 'pagat' for update;
  if not found then raise exception 'Cobrament no trobat'; end if;
  update payments set status = 'anul·lat' where id = p_id;
  if v.concept = 'sessio_solta' and v.user_id is not null then
    update profiles set extra_credits = greatest(0, extra_credits - v.qty) where id = v.user_id;
  end if;
end $$;
