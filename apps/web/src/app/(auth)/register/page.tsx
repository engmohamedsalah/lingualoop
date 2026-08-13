import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { RegisterForm } from "@/features/auth/forms";

export default async function RegisterPage() {
  const user = await getSessionUser();
  if (user) redirect(user.role === "admin" ? "/admin" : user.role === "teacher" ? "/teach" : "/app");

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="flex w-full flex-col items-center gap-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-2xl shadow-lg">🎈</div>
          <span className="text-title-sm font-bold text-primary">LinguaLoop</span>
        </div>
        <RegisterForm />
      </div>
    </main>
  );
}
