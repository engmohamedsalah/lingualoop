import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { ItemLibrary } from "@/features/teacher/items";
import type { ItemBankItemDto } from "@lingualoop/types";

export default async function ItemsPage() {
  const user = await requireTeachingContext();
  const [bank, lessons] = await Promise.all([
    prisma.itemBankItem.findMany({
      where: { authorId: user.id, orgId: user.orgId, archived: false },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.lesson.findMany({
      where: { authorId: user.id, orgId: user.orgId },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true },
    }),
  ]);

  const items: ItemBankItemDto[] = bank.map((b) => ({
    id: b.id,
    aspect: b.aspect as never,
    fields: JSON.parse(b.fields) as Record<string, string>,
    cefrLevel: b.cefrLevel,
    skill: b.skill as never,
    archived: b.archived,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }));

  return <ItemLibrary initialItems={items} lessons={lessons} />;
}
