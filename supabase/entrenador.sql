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
