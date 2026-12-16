# Room5 · App de socis (MVP)

Web app instal·lable (PWA) per a reserves, WOD i administració del club Room5 Manresa.
Funciona al mòbil, la tauleta i l'ordinador.

## Què fa ara (fase 1)
- **Socis**: reservar i cancel·lar classes (màx. 12 per classe), veure sessions que queden del mes segons la tarifa, WOD del dia, tarifes.
- **Regles**: cancel·lació gratis fins 1 h abans; després la sessió es perd. Si no queden sessions, es fa servir una sessió solta (12 €).
- **Staff (Admin)**: qui hi ha apuntat avui, carregar WOD, obrir l'horari de la setmana, assignar tarifa i sessions soltes als socis.

## Provar-la al teu ordinador (sense cap compte)
1. Instal·la Node.js 22 (nodejs.org).
2. En aquesta carpeta: `npm install` i després `npm run dev`.
3. Obre http://localhost:3000. Surt la franja groga "MODE DEMO": dades de prova, no es guarda res.

## Posar-la en marxa de veritat
1. Crea un projecte a supabase.com (regió UE). A *SQL Editor* executa `supabase/schema.sql` i després `supabase/seed.sql`.
2. Copia `.env.example` a `.env.local` i posa-hi la URL i la clau "anon" del projecte.
3. Entra a l'app amb el teu correu i, a Supabase > Table editor > profiles, canvia el teu `role` a `staff`.
4. Publica-la a Vercel connectant el repositori de GitHub i posant les mateixes variables.

## Horari
L'horari real (90 franges, dilluns a dissabte) és a `src/lib/horari.ts`. Si canvia, edita'l allà i executa `npm run seed` per actualitzar `supabase/seed.sql`.

## Tecnologia
Next.js 15 (React) · Supabase (Postgres, accés per correu, seguretat per fila) · Tailwind CSS · Vercel.
Les regles de reserva viuen a la base de dades (`book_session`, `cancel_booking`), així ningú se les pot saltar.

## Pendent (fases següents)
- Fase 2 · Cobraments: Stripe (rebut SEPA mensual, targeta per a nous, efectiu registrat a caixa), sessió solta i "porta un amic" (-50 %).
- Fase 3 · Botiga: productes i preus, comandes per recollir al box.
- Altres: resultats i rànquing, avisos, notificacions.
