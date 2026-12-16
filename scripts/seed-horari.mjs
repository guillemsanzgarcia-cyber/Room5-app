// Genera el bloc d'horari de supabase/seed.sql a partir de src/lib/horari.ts
import { readFileSync, writeFileSync } from "node:fs";
const src = readFileSync(new URL("../src/lib/horari.ts", import.meta.url), "utf8");
const raw = JSON.parse("[" + src.match(/HORARI_RAW = \[([\s\S]*?)\];/)[1].trim().replace(/,\s*$/, "") + "]");
const SP = { P: "Principal", A: "Pista A", B: "Pista B" };
const pad = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const rows = [];
raw.forEach((row, i) => {
  const it = row.split("|").map((x) => { const [t, type, sp] = x.split(" "); const [h, m] = t.split(":").map(Number); return { s: h * 60 + m, type, sp: SP[sp] }; });
  it.forEach((x, j) => { const e = x.type === "open" && it[j + 1] ? it[j + 1].s : x.s + 60; rows.push(`  (${i + 1},'${pad(x.s)}','${pad(e)}','${x.type}','${x.sp}')`); });
});
const block = `-- HORARI (generat amb: npm run seed)\ndelete from schedule_template;\ninsert into schedule_template (weekday, start_time, end_time, class_type_id, space) values\n${rows.join(",\n")};\n`;
const seedPath = new URL("../supabase/seed.sql", import.meta.url);
const seed = readFileSync(seedPath, "utf8");
writeFileSync(seedPath, seed.replace(/-- HORARI[\s\S]*$/, block));
console.log(rows.length + " franges");
