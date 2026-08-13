import { requireRole } from "@/lib/auth";
import { Shell } from "@/components/shell";

export default async function TeachLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("teacher", "admin");
  return (
    <Shell user={user} active="/teach">
      {children}
    </Shell>
  );
}
