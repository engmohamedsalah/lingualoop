import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { QuickItems } from "@/features/teacher/items";

export default async function ItemsPage() {
  const user = await requireRole("teacher", "admin");
  const lessons = await prisma.lesson.findMany({
    where: { authorId: user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true },
  });

  return <QuickItems lessons={lessons} />;
}
