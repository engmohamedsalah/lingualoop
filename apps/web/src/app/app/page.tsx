import { requireRole } from "@/lib/auth";
import { StudentHome } from "@/features/student/home";
import { prisma } from "@lingualoop/db";
import { redirect } from "next/navigation";

export default async function AppHomePage() {
  const user = await requireRole("learner");
  const preference = await prisma.userPreference.findUnique({ where: { userId: user.id }, select: { onboardingCompletedAt: true } });
  if (!preference?.onboardingCompletedAt) redirect("/app/onboarding");
  return <StudentHome user={user} />;
}
