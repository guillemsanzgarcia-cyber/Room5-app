-- Room5 · Tarifa Entrenador (0 €, tot il·limitat, no surt a les tarifes)
alter table plans add column if not exists public boolean not null default true;
insert into plans (id, name, price_cents, guided_per_month, open_per_month, sort, public)
values ('entrenador','Entrenador',0,null,null,9,false)
on conflict (id) do update set price_cents = 0, guided_per_month = null, open_per_month = null, public = false;
