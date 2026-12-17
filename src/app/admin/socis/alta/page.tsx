import { InviteForm } from "@/components/coach/InviteForm";
import { getInvites, getPlans } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function AdminInvite() {
  const [plans, invites] = await Promise.all([getPlans(), getInvites()]);
  return (
    <>
      <div>
        <h1 className="font-display font-extrabold text-4xl uppercase">Nova alta</h1>
        <p className="text-sm text-muted">Deixa el soci preparat i envia-li l&apos;enllaç. Quan entri amb el seu correu ja tindrà la tarifa.</p>
      </div>
      <InviteForm plans={plans} invites={invites} />
    </>
  );
}
