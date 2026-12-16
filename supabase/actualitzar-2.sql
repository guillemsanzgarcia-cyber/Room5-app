-- Room5 · Actualització 2. Enganxa-ho a Supabase > SQL Editor > Run.
alter table sessions add column if not exists title text;
alter table sessions drop constraint if exists sessions_starts_at_space_key;
create unique index if not exists sessions_slot_active on sessions (starts_at, space) where not cancelled;
insert into class_types values ('event','Esdeveniment','dirigida','#0D1B2E') on conflict do nothing;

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

delete from schedule_template;
insert into schedule_template (weekday, start_time, end_time, class_type_id, space, capacity)
select d, t::time, t::time + interval '1 hour', c, case s when 'P' then 'Principal' when 'A' then 'Pista A' else 'Pista B' end, case c when 'teamwod' then 20 else 12 end
from (values (1,'07:00','wod','P'),(1,'09:00','core','P'),(1,'10:00','wod','P'),(1,'13:15','hybrid','P'),(1,'15:15','wod','P'),(1,'16:30','wod','B'),(1,'17:00','wod','A'),(1,'17:30','core','B'),(1,'18:00','hybrid','A'),(1,'18:30','wod','B'),(1,'19:00','funcional','A'),(1,'19:30','hybrid','B'),(1,'20:00','wod','A'),(2,'07:00','wod','P'),(2,'09:30','wod','P'),(2,'13:15','wod','P'),(2,'15:15','wod','P'),(2,'16:30','wod','B'),(2,'17:00','hybrid','A'),(2,'17:30','wod','B'),(2,'18:00','haltero','A'),(2,'18:30','hybrid','B'),(2,'19:00','wod','A'),(2,'19:30','funcional','B'),(2,'20:00','wod','A'),(3,'07:00','wod','P'),(3,'09:00','wod','P'),(3,'10:00','hybrid','P'),(3,'13:15','wod','P'),(3,'15:15','wod','P'),(3,'16:30','funcional','B'),(3,'17:00','wod','A'),(3,'17:30','wod','B'),(3,'18:00','hybrid','A'),(3,'18:30','wod','B'),(3,'19:00','wod','A'),(3,'19:30','hybrid','B'),(3,'20:00','wod','A'),(4,'07:00','hybrid','P'),(4,'09:30','haltero','P'),(4,'10:30','wod','P'),(4,'13:15','funcional','P'),(4,'15:15','wod','P'),(4,'16:30','wod','B'),(4,'17:00','funcional','A'),(4,'17:30','wod','B'),(4,'18:00','wod','A'),(4,'18:30','haltero','B'),(4,'19:00','core','A'),(4,'19:30','wod','B'),(4,'20:00','hybrid','A'),(5,'07:00','wod','P'),(5,'09:00','funcional','P'),(5,'10:00','wod','P'),(5,'13:15','wod','P'),(5,'15:15','wod','P'),(5,'16:30','hybrid','P'),(5,'17:30','funcional','P'),(5,'18:30','wod','P'),(6,'09:30','teamwod','P'),(6,'10:30','teamwod','P')) v(d,t,c,s);
insert into schedule_template (weekday, start_time, end_time, class_type_id, space, capacity)
select d, g::time, g::time + interval '30 min', 'open', 'Open Box', 10
from (values (1,'07:00','21:00'),(2,'07:00','21:00'),(3,'07:00','21:00'),(4,'07:00','21:00'),(5,'07:00','19:30'),(6,'09:00','12:00')) v(d,a,b), generate_series('2000-01-01'::date + a::time, '2000-01-01'::date + b::time - interval '30 min', interval '30 min') g;

delete from sessions s where s.starts_at > now() and s.title is null and not s.cancelled
  and not exists (select 1 from bookings b where b.session_id = s.id and b.status = 'reservada');
insert into sessions (starts_at, ends_at, class_type_id, space, capacity)
select (w + (t.weekday - 1) + t.start_time) at time zone 'Europe/Madrid', (w + (t.weekday - 1) + t.end_time) at time zone 'Europe/Madrid', t.class_type_id, t.space, t.capacity
from schedule_template t, (select date_trunc('week', now() at time zone 'Europe/Madrid')::date + n * 7 as w from generate_series(0,1) n) x
where (w + (t.weekday - 1) + t.start_time) at time zone 'Europe/Madrid' > now()
  and not exists (select 1 from sessions s where s.starts_at = (w + (t.weekday - 1) + t.start_time) at time zone 'Europe/Madrid' and s.space = t.space);
