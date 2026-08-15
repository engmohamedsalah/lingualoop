import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { ASPECT_FIELDS } from "@lingualoop/types";
import type { Aspect, Skill } from "@lingualoop/types";
import { requireTeachingContext } from "@/lib/auth";
import { LessonBuilder, type ItemDraft } from "@/features/teacher/lesson-builder";

const skills: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

function parseStringArray(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function parseFields(value: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );
  } catch {
    return {};
  }
}

export default async function EditLessonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireTeachingContext();
  const { id } = await params;
  const lesson = await prisma.lesson.findFirst({
    where: { id, authorId: user.id, orgId: user.orgId },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      resources: true,
      versions: {
        where: { status: "draft" },
        orderBy: { versionNumber: "desc" },
        take: 1,
        include: {
          items: { orderBy: { sortOrder: "asc" } },
          resources: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });
  if (!lesson) notFound();

  const draft = lesson.versions[0];
  const content = draft ?? lesson;
  const parsedSkills = parseStringArray(content.skills).filter((skill): skill is Skill => skills.includes(skill as Skill));
  const items = content.items.flatMap<ItemDraft>((item) => {
    if (!(item.aspect in ASPECT_FIELDS) || !skills.includes(item.skill as Skill)) return [];
    return [{
      id: item.id,
      aspect: item.aspect as Aspect,
      fields: parseFields(item.fields),
      cefrLevel: item.cefrLevel,
      skill: item.skill as Skill,
    }];
  });

  return (
    <LessonBuilder
      initial={{
        id: lesson.id,
        title: content.title,
        description: content.description,
        objective: content.objective,
        cefrLevel: content.cefrLevel,
        skills: parsedSkills,
        items,
        resources: content.resources.map((resource) => ({ url: resource.url, title: resource.title })),
        status: draft?.status ?? lesson.status,
        hasPublishedVersion: lesson.status === "published",
      }}
    />
  );
}
