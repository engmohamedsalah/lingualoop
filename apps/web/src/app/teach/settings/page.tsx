import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { TeacherSettingsForm } from "@/features/teacher/teacher-settings";

export default async function TeachSettingsPage() {
  const user = await requireTeachingContext();
  const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const klass = await prisma.classGroup.findUnique({ where: { id: user.classGroupId } });

  return (
    <TeacherSettingsForm
      initial={{
        name: dbUser.name,
        email: dbUser.email,
        classGroupId: klass?.id ?? null,
        className: klass?.name ?? null,
        defaultLevel: klass?.defaultLevel ?? null,
      }}
    />
  );
}
