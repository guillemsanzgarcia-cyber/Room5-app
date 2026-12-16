// Genera el bloc d'horari de supabase/seed.sql i supabase/actualitzar-horari.sql a partir de src/lib/horari.ts
import { readFileSync, writeFileSync } from "node:fs";
const { horari } = await import("../src/lib/horari.ts");
const rows = horari().map((s) => `  (${s.weekday},'${s.start}','${s.end}','${s.type}','${s.space}')`);
const block = `-- HORARI (generat amb: npm run seed)\ndelete from schedule_template;\ninsert into schedule_template (weekday, start_time, end_time, class_type_id, space) values\n${rows.join(",\n")};\n`;
const seedPath = new URL("../supabase/seed.sql", import.meta.url);
writeFileSync(seedPath, readFileSync(seedPath, "utf8").replace(/-- HORARI[\s\S]*$/, block));
const update = `-- Room5: actualitza l'horari a una base de dades que ja funciona.
-- Enganxa-ho a Supabase > SQL Editor > Run. Es pot executar tantes vegades com calgui.
${block}
-- Treu les franges futures que ja no són a l'horari (només si ningú les ha reservat)
delete from sessions s
where s.starts_at > now()
  and not exists (select 1 from bookings b where b.session_id = s.id and b.status = 'reservada')
  and not exists (
    select 1 from schedule_template t
    where t.class_type_id = s.class_type_id and t.space = s.space
      and t.weekday = extract(isodow from s.starts_at at time zone 'Europe/Madrid')
      and t.start_time = (s.starts_at at time zone 'Europe/Madrid')::time
      and t.end_time = (s.ends_at at time zone 'Europe/Madrid')::time);

-- Torna a crear aquesta setmana i les 3 següents amb l'horari nou
insert into sessions (starts_at, ends_at, class_type_id, space, capacity)
select ((w.monday + (t.weekday - 1)) + t.start_time) at time zone 'Europe/Madrid',
       ((w.monday + (t.weekday - 1)) + t.end_time) at time zone 'Europe/Madrid',
       t.class_type_id, t.space, t.capacity
from schedule_template t,
     (select (date_trunc('week', (now() at time zone 'Europe/Madrid')) + make_interval(weeks => g))::date as monday
      from generate_series(0, 3) g) w
where exists (select 1 from sessions x where date_trunc('week', x.starts_at at time zone 'Europe/Madrid')::date = w.monday)
   or w.monday = date_trunc('week', (now() at time zone 'Europe/Madrid'))::date
on conflict (starts_at, space) do nothing;
`;
writeFileSync(new URL("../supabase/actualitzar-horari.sql", import.meta.url), update);
console.log(rows.length + " franges");
