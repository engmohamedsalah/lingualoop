import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { TeacherSettingsForm } from "@/features/teacher/teacher-settings";

export default async function TeachSettingsPage() {
  const user = await requireRole("teacher", "admin");
  const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const klass = user.classGroupId
    ? await prisma.classGroup.findUnique({ where: { id: user.classGroupId } })
    : null;

  return (
    <TeacherSettingsForm
      initial={{
        name: dbUser.name,
        email: dbUser.email,
        className: klass?.name ?? null,
        inviteCode: klass?.inviteCode ?? null,
        defaultLevel: klass?.defaultLevel ?? null,
      }}
      notificationsEnabled
    />
  );
}
