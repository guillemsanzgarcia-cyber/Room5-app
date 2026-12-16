import { redirect } from "next/navigation";
import { getMe } from "@/lib/repo";

export default async function CoachLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (me?.role !== "staff") redirect("/");
  return <div className="flex flex-col gap-4">{children}</div>;
}
