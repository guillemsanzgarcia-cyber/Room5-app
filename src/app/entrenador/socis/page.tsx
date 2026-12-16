import Link from "next/link";
import { BackHeader } from "@/components/coach/BackHeader";
import { MemberList } from "@/components/coach/MemberList";
import { getMembers, getPlans } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function CoachMembers() {
  const [members, plans] = await Promise.all([getMembers(), getPlans()]);
  return (
    <>
      <div className="flex items-center gap-2">
        <div className="flex-1"><BackHeader title="Socis" sub={`${members.filter((m) => m.active).length} actius`} /></div>
        <Link href="/entrenador/alta" className="h-11 px-4 rounded-2xl bg-r5red text-white font-bold grid place-items-center">+ Alta</Link>
      </div>
      <MemberList members={members} plans={plans} />
    </>
  );
}
