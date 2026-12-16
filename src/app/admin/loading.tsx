/** Es mostra a l'instant mentre la pàgina carrega (en lloc d'esperar en blanc) */
export default function Loading() {
  return (
    <div className="flex flex-col gap-4 animate-pulse" aria-busy="true" aria-label="Carregant">
      <div className="h-10 w-48 rounded-xl bg-slate-200" />
      <div className="flex gap-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-16 w-14 rounded-2xl bg-slate-200" />)}</div>
      {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-24 rounded-2xl bg-white" />)}
    </div>
  );
}
