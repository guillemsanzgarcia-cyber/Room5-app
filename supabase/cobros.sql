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
