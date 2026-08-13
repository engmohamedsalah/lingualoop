import { requireRole } from "@/lib/auth";
import { Shell } from "@/components/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("learner", "teacher", "admin");
  return (
    <Shell user={user} active="/app">
      {children}
    </Shell>
  );
}
