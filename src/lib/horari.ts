// Horari setmanal real de Room5 (foto de l'horari, desembre 2026).
// Una línia per dia (dilluns → dissabte): "hora TIPUS espai", P = Principal, A = Pista A, B = Pista B.
// Les classes dirigides duren 60 min.
// Open Box (entrenament lliure): es reserva en franges de 30 min, a part (vegeu OPEN_BOX).
// Si canvia l'horari: edita'l aquí i a supabase/seed.sql (es genera amb `npm run seed`).
export const HORARI_RAW = [
  "7:00 wod P|9:00 core P|10:00 wod P|13:15 hybrid P|15:15 wod P|16:30 wod B|17:00 wod A|17:30 core B|18:00 hybrid A|18:30 wod B|19:00 funcional A|19:30 hybrid B|20:00 wod A",
  "7:00 wod P|9:30 wod P|13:15 wod P|15:15 wod P|16:30 wod B|17:00 hybrid A|17:30 wod B|18:00 haltero A|18:30 hybrid B|19:00 wod A|19:30 funcional B|20:00 wod A",
  "7:00 wod P|9:00 wod P|10:00 hybrid P|13:15 wod P|15:15 wod P|16:30 funcional B|17:00 wod A|17:30 wod B|18:00 hybrid A|18:30 wod B|19:00 wod A|19:30 hybrid B|20:00 wod A",
  "7:00 hybrid P|9:30 haltero P|10:30 wod P|13:15 funcional P|15:15 wod P|16:30 wod B|17:00 funcional A|17:30 wod B|18:00 wod A|18:30 haltero B|19:00 core A|19:30 wod B|20:00 hybrid A",
  "7:00 wod P|9:00 funcional P|10:00 wod P|13:15 wod P|15:15 wod P|16:30 hybrid P|17:30 funcional P|18:30 wod P",
  "9:30 teamwod P|10:30 teamwod P",
];

// Open Box: [primera franja, final] per dia (1 = dilluns). Franges de 30 min.
export const OPEN_BOX: Record<number, [string, string][]> = {
  1: [["07:00", "21:00"]],
  2: [["07:00", "21:00"]],
  3: [["07:00", "21:00"]],
  4: [["07:00", "21:00"]],
  5: [["07:00", "19:30"]],
  6: [["09:00", "12:00"]], // dissabte: per confirmar
};

const SPACES: Record<string, string> = { P: "Principal", A: "Pista A", B: "Pista B" };
const pad = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export type Slot = { weekday: number; start: string; end: string; type: string; space: string; capacity: number };

// Places per tipus (la resta, 12)
export const CAPACITY: Record<string, number> = { open: 10, teamwod: 20 };
const cap = (type: string) => CAPACITY[type] ?? 12;

export function horari(): Slot[] {
  const out: Slot[] = [];
  HORARI_RAW.forEach((row, i) => {
    const items = row.split("|").map((x) => {
      const [t, type, sp] = x.split(" ");
      const [h, m] = t.split(":").map(Number);
      return { start: h * 60 + m, type, space: SPACES[sp] };
    });
    items.forEach((s) => {
      const end = s.start + 60;
      out.push({ weekday: i + 1, start: pad(s.start), end: pad(end), type: s.type, space: s.space, capacity: cap(s.type) });
    });
  });
  for (const [wd, ranges] of Object.entries(OPEN_BOX)) {
    for (const [a, b] of ranges) {
      const toM = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
      for (let m = toM(a); m < toM(b); m += 30) {
        out.push({ weekday: Number(wd), start: pad(m), end: pad(m + 30), type: "open", space: "Open Box", capacity: cap("open") });
      }
    }
  }
  return out.sort((x, y) => x.weekday - y.weekday || x.start.localeCompare(y.start));
}
