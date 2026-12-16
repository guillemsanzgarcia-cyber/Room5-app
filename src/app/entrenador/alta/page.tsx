import { BackHeader } from "@/components/coach/BackHeader";
import { InviteForm } from "@/components/coach/InviteForm";
import { getInvites, getPlans } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function CoachInvite() {
  const [plans, invites] = await Promise.all([getPlans(), getInvites()]);
  return (
    <>
      <BackHeader title="Nova alta" sub="Deixa'l preparat i envia-li l'enllaç" />
      <InviteForm plans={plans} invites={invites} />
    </>
  );
}
