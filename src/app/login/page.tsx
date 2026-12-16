import { signInAction, signInPasswordAction } from "@/app/actions";

export default async function Login({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="min-h-[80dvh] grid place-items-center">
      <div className="w-full max-w-sm bg-navy text-white rounded-3xl p-7">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/escut.png" alt="Room5" width={64} height={64} className="w-16 h-16" />
        <h1 className="font-display font-extrabold text-4xl uppercase mt-4">Room 5</h1>
        <p className="text-soft text-sm">Entra amb el teu correu. T&apos;enviarem un enllaç per accedir, sense contrasenya.</p>
        {sp.sent ? (
          <div className="mt-5 bg-navy-2 rounded-2xl p-4 text-sm">📩 Mira el correu (també el correu brossa) i toca l&apos;enllaç <b>en aquest mateix navegador</b>. <a href="/login" className="underline text-soft block mt-2">Tornar a enviar</a></div>
        ) : (
          <>
            <form action={signInAction} className="mt-5 flex flex-col gap-3">
              <input name="email" type="email" required placeholder="el-teu@correu.com"
                className="h-12 rounded-xl px-4 text-navy bg-white" />
              <button className="h-12 rounded-xl bg-r5red font-semibold">Enviar enllaç</button>
            </form>
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-soft">Tinc contrasenya</summary>
              <form action={signInPasswordAction} className="mt-3 flex flex-col gap-3">
                <input name="email" type="email" required placeholder="el-teu@correu.com"
                  className="h-12 rounded-xl px-4 text-navy bg-white" />
                <input name="password" type="password" required placeholder="Contrasenya"
                  className="h-12 rounded-xl px-4 text-navy bg-white" />
                <button className="h-12 rounded-xl bg-white text-navy font-semibold">Entrar</button>
              </form>
              <p className="text-xs text-soft mt-2">Encara no en tens? Entra un cop amb l&apos;enllaç del correu i crea-la a <b>Perfil → Contrasenya</b>.</p>
            </details>
          </>
        )}
        {sp.error && <p className="text-sm text-red-300 mt-3">{sp.error}</p>}
      </div>
    </div>
  );
}
