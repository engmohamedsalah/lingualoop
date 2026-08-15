import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { RegisterForm } from "@/features/auth/forms";
import { sessionDestination } from "@/features/class-context/service";
import { safeInternalReturnPath } from "@/features/auth/registration";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const returnTo = safeInternalReturnPath(next);
  const user = await getSessionUser();
  if (user) redirect(returnTo ?? sessionDestination(user));

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="flex w-full flex-col items-center gap-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-2xl shadow-lg">🎈</div>
          <span className="text-title-sm font-bold text-primary">LinguaLoop</span>
        </div>
        <RegisterForm returnTo={returnTo ?? undefined} />
      </div>
    </main>
  );
}
