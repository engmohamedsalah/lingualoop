import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { SettingsForm } from "@/features/student/settings";

export default async function SettingsPage() {
  const user = await requireRole("learner");
  const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

  return (
    <SettingsForm
      initial={{
        name: dbUser.name,
        email: dbUser.email,
        nativeLanguage: dbUser.nativeLanguage ?? "English",
        targetExam: dbUser.targetExam,
        targetScore: dbUser.targetScore,
        targetDate: dbUser.targetDate ? dbUser.targetDate.toISOString().slice(0, 10) : null,
        recordingConsent: dbUser.recordingConsent,
        teacherVisibility: dbUser.teacherVisibility,
        leaderboardVisible: dbUser.leaderboardVisible,
      }}
    />
  );
}
