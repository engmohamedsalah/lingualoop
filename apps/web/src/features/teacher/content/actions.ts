"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import {
  archiveRoot,
  clonePublishedToDraft,
  createPrismaContentVersionRepository,
  type ContentKind,
} from "./version-service";

const commandSchema = z.object({
  kind: z.enum(["lesson", "test"]),
  rootId: z.string().min(1).max(100),
});

function parseCommand(formData: FormData): z.infer<typeof commandSchema> | null {
  const parsed = commandSchema.safeParse({ kind: formData.get("kind"), rootId: formData.get("rootId") });
  return parsed.success ? parsed.data : null;
}

function routeSegment(kind: ContentKind): "lessons" | "tests" {
  return kind === "lesson" ? "lessons" : "tests";
}

export async function prepareContentRevisionAction(formData: FormData): Promise<void> {
  const actor = await requireTeachingContext();
  const command = parseCommand(formData);
  if (!command) redirect("/teach");

  const result = await clonePublishedToDraft(createPrismaContentVersionRepository(prisma), {
    actor,
    rootId: command.rootId,
    kind: command.kind,
  });
  const segment = routeSegment(command.kind);
  if (!result.ok) redirect(`/teach/${segment}/${command.rootId}?error=${result.code}`);
  redirect(`/teach/${segment}/${command.rootId}/edit`);
}

export async function archiveContentAction(formData: FormData): Promise<void> {
  const actor = await requireTeachingContext();
  const command = parseCommand(formData);
  if (!command) redirect("/teach");
  await archiveRoot(createPrismaContentVersionRepository(prisma), {
    actor,
    rootId: command.rootId,
    kind: command.kind,
  });
  const segment = routeSegment(command.kind);
  revalidatePath(`/teach/${segment}`);
  redirect(`/teach/${segment}`);
}

export async function duplicateContentAction(formData: FormData): Promise<void> {
  const actor = await requireTeachingContext();
  const command = parseCommand(formData);
  if (!command) redirect("/teach");

  const duplicateId = command.kind === "lesson"
    ? await duplicateLesson(command.rootId, actor.id, actor.orgId, actor.classGroupId)
    : await duplicateTest(command.rootId, actor.id, actor.orgId);
  if (!duplicateId) {
    const segment = routeSegment(command.kind);
    redirect(`/teach/${segment}/${command.rootId}?error=not_found`);
  }
  redirect(`/teach/${routeSegment(command.kind)}/${duplicateId}/edit`);
}

async function duplicateLesson(rootId: string, authorId: string, orgId: string, classGroupId: string): Promise<string | null> {
  const source = await prisma.lesson.findFirst({
    where: { id: rootId, authorId, orgId, status: { not: "archived" } },
    include: {
      versions: {
        orderBy: { versionNumber: "desc" },
        take: 1,
        include: { items: { orderBy: { sortOrder: "asc" } }, resources: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });
  const version = source?.versions[0];
  if (!source || !version) return null;
  const title = `Copy of ${version.title}`;
  const created = await prisma.lesson.create({
    data: {
      orgId,
      authorId,
      classGroupId,
      title,
      description: version.description,
      objective: version.objective,
      cefrLevel: version.cefrLevel,
      skills: version.skills,
      status: "draft",
      items: {
        create: version.items.map(({ aspect, fields, cefrLevel, skill, sortOrder }) => ({ aspect, fields, cefrLevel, skill, sortOrder })),
      },
      resources: { create: version.resources.map(({ url, title: resourceTitle }) => ({ url, title: resourceTitle })) },
      versions: {
        create: {
          versionNumber: 1,
          status: "draft",
          title,
          description: version.description,
          objective: version.objective,
          cefrLevel: version.cefrLevel,
          skills: version.skills,
          createdById: authorId,
          items: {
            create: version.items.map(({ aspect, fields, cefrLevel, skill, sortOrder }) => ({ aspect, fields, cefrLevel, skill, sortOrder })),
          },
          resources: {
            create: version.resources.map(({ kind, url, title: resourceTitle, sortOrder }) => ({ kind, url, title: resourceTitle, sortOrder })),
          },
        },
      },
    },
    select: { id: true },
  });
  return created.id;
}

async function duplicateTest(rootId: string, authorId: string, orgId: string): Promise<string | null> {
  const source = await prisma.test.findFirst({
    where: { id: rootId, authorId, orgId, status: { not: "archived" } },
    include: {
      versions: {
        orderBy: { versionNumber: "desc" },
        take: 1,
        include: { questions: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });
  const version = source?.versions[0];
  if (!source || !version) return null;
  const title = `Copy of ${version.title}`;
  const questionData = version.questions.map(({ type, prompt, passage, skill, cefrLevel, points, sortOrder, options, answer }) => ({
    type, prompt, passage, skill, cefrLevel, points, sortOrder, options, answer,
  }));
  const created = await prisma.test.create({
    data: {
      orgId,
      authorId,
      title,
      instructions: version.instructions,
      cefrLevel: version.cefrLevel,
      timeLimitMin: version.timeLimitMin,
      shuffle: version.shuffle,
      status: "draft",
      questions: { create: questionData },
      versions: {
        create: {
          versionNumber: 1,
          status: "draft",
          title,
          instructions: version.instructions,
          cefrLevel: version.cefrLevel,
          timeLimitMin: version.timeLimitMin,
          shuffle: version.shuffle,
          createdById: authorId,
          questions: { create: questionData },
        },
      },
    },
    select: { id: true },
  });
  return created.id;
}
