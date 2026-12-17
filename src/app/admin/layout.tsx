import { redirect } from "next/navigation";
import { AdminSubnav } from "@/components/AdminSubnav";
import { getMe } from "@/lib/repo";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (me?.role !== "staff") redirect("/");
  return (
    <div className="flex flex-col gap-4">
      <div className="admin-wide hidden" />
      <AdminSubnav />
      {children}
    </div>
  );
}
