"use server";

import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { suggestLessonContent } from "@lingualoop/ai";
import type { Aspect, NewLearningItemInput, QuestionType, TeacherPrepSuggestion } from "@lingualoop/types";
import { ASPECT_FIELDS } from "@lingualoop/types";
import { requireUser } from "@/lib/auth";
import { aiDeps } from "@/lib/ai-deps";

/** Parses a JSON string safely â€” malformed input becomes null instead of throwing. */
function safeJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/* ---------- AI: teacher lesson-prep assistant ---------- */

export async function aiSuggestAction(topic: string): Promise<TeacherPrepSuggestion> {
  await requireUser();
  const { result } = await suggestLessonContent(aiDeps, topic);
  return result;
}

/* ---------- lesson builder ---------- */

const itemSchema = z.object({
  aspect: z.string().min(1),
  fields: z.record(z.string(), z.string()),
  cefrLevel: z.string().default("B1"),
  skill: z.string().default("Reading"),
});

const lessonSchema = z.object({
  title: z.string().min(2),
  description: z.string().optional().default(""),
  objective: z.string().optional().default(""),
  cefrLevel: z.string().default("B1"),
  skills: z.array(z.string()).default([]),
  items: z.array(itemSchema).default([]),
  resources: z.array(z.object({ url: z.string(), title: z.string() })).default([]),
  publish: z.boolean().default(true),
});

export type CreateLessonResult = { ok: true; id: string; published: boolean } | { ok: false; error: string };

export async function createLessonAction(formData: FormData): Promise<CreateLessonResult> {
  const user = await requireUser();
  if (user.role !== "teacher" && user.role !== "admin") return { ok: false, error: "Teacher access required." };

  const parsed = lessonSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    objective: formData.get("objective"),
    cefrLevel: formData.get("cefrLevel") ?? "B1",
    skills: safeJson<string[]>(String(formData.get("skills") ?? "[]")) ?? [],
    items: safeJson<Array<z.infer<typeof itemSchema>>>(String(formData.get("items") ?? "[]")) ?? [],
    resources: safeJson<Array<{ url: string; title: string }>>(String(formData.get("resources") ?? "[]")) ?? [],
    publish: formData.get("publish") !== "false",
  });
  if (!parsed.success) return { ok: false, error: "Check the lesson fields." };
  if (parsed.data.items.length === 0) return { ok: false, error: "Add at least one item." };

  const membership = await prisma.membership.findFirst({
    where: { userId: user.id, role: { in: ["teacher", "admin"] } },
    orderBy: { role: "desc" },
  });
  if (!membership) return { ok: false, error: "You're not attached to a class yet." };
  const klass = await prisma.classGroup.findUniqueOrThrow({ where: { id: membership.classGroupId } });

  const lesson = await prisma.lesson.create({
    data: {
      orgId: klass.orgId,
      authorId: user.id,
      classGroupId: klass.id,
      title: parsed.data.title,
      description: parsed.data.description,
      objective: parsed.data.objective,
      cefrLevel: parsed.data.cefrLevel,
      skills: JSON.stringify(parsed.data.skills),
      status: parsed.data.publish ? "published" : "draft",
      items: {
        create: parsed.data.items.map((item, i) => ({
          aspect: item.aspect,
          fields: JSON.stringify(item.fields),
          cefrLevel: item.cefrLevel,
          skill: item.skill,
          sortOrder: i,
        })),
      },
      resources: {
        create: parsed.data.resources.map((r) => ({ url: r.url, title: r.title })),
      },
    },
  });

  if (parsed.data.publish) {
    await prisma.lessonAssignment.create({
      data: { lessonId: lesson.id, classGroupId: klass.id, status: "assigned" },
    });
    const learners = await prisma.membership.findMany({ where: { classGroupId: klass.id, role: "learner" } });
    await prisma.notification.createMany({
      data: learners.map((m) => ({
        userId: m.userId,
        kind: "lesson_sent",
        payload: JSON.stringify({ text: `Nancy added a lesson: "${lesson.title}"` }),
      })),
    });
  }

  return { ok: true, id: lesson.id, published: parsed.data.publish };
}

/* ---------- test builder ---------- */

const questionSchema = z.object({
  type: z.enum(["mcq", "gapFill", "reading", "writing", "listening"]),
  prompt: z.string().min(1),
  passage: z.string().optional().default(""),
  skill: z.string().default("Reading"),
  cefrLevel: z.string().default("B1"),
  points: z.number().int().min(1).default(1),
  options: z.array(z.string()).default([]),
  answer: z.string().default(""),
});

const testSchema = z.object({
  title: z.string().min(2),
  instructions: z.string().optional().default(""),
  cefrLevel: z.string().default("B1"),
  timeLimitMin: z.number().int().min(1).max(180).default(10),
  questions: z.array(questionSchema).min(1),
});

export type CreateTestResult = { ok: true; id: string } | { ok: false; error: string };

export async function createTestAction(formData: FormData): Promise<CreateTestResult> {
  const user = await requireUser();
  if (user.role !== "teacher" && user.role !== "admin") return { ok: false, error: "Teacher access required." };

  const parsed = testSchema.safeParse({
    title: formData.get("title"),
    instructions: formData.get("instructions"),
    cefrLevel: formData.get("cefrLevel") ?? "B1",
    timeLimitMin: Number(formData.get("timeLimitMin") ?? 10),
    questions: safeJson<Array<z.infer<typeof questionSchema>>>(String(formData.get("questions") ?? "[]")) ?? [],
  });
  if (!parsed.success) return { ok: false, error: "Check the test fields and questions." };

  const membership = await prisma.membership.findFirst({
    where: { userId: user.id, role: { in: ["teacher", "admin"] } },
    orderBy: { role: "desc" },
  });
  if (!membership) return { ok: false, error: "You're not attached to a class yet." };
  const klass = await prisma.classGroup.findUniqueOrThrow({ where: { id: membership.classGroupId } });

  const test = await prisma.test.create({
    data: {
      orgId: klass.orgId,
      authorId: user.id,
      title: parsed.data.title,
      instructions: parsed.data.instructions,
      cefrLevel: parsed.data.cefrLevel,
      timeLimitMin: parsed.data.timeLimitMin,
      status: "published",
      questions: {
        create: parsed.data.questions.map((q, i) => ({
          type: q.type as QuestionType,
          prompt: q.prompt,
          passage: q.passage,
          skill: q.skill,
          cefrLevel: q.cefrLevel,
          points: q.points,
          sortOrder: i,
          options: JSON.stringify(q.options),
          answer: q.answer,
        })),
      },
    },
  });

  await prisma.testAssignment.create({
    data: { testId: test.id, classGroupId: klass.id, status: "assigned" },
  });
  const learners = await prisma.membership.findMany({ where: { classGroupId: klass.id, role: "learner" } });
  await prisma.notification.createMany({
    data: learners.map((m) => ({
      userId: m.userId,
      kind: "test_assigned",
      payload: JSON.stringify({ text: `Nancy assigned a test: "${test.title}"` }),
    })),
  });

  return { ok: true, id: test.id };
}

/* ---------- level schemes ---------- */
const schemeSchema = z.object({
  name: z.string().min(2),
  levels: z.array(z.string().min(1)).min(2),
  perSkill: z.boolean().default(false),
  levelsBySkill: z.record(z.string(), z.array(z.string())).default({}),
});

export async function createLevelSchemeAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.role !== "teacher" && user.role !== "admin") return { ok: false, error: "Teacher access required." };

  const parsed = schemeSchema.safeParse({
    name: formData.get("name"),
    levels: safeJson<string[]>(String(formData.get("levels") ?? "[]")) ?? [],
    perSkill: formData.get("perSkill") === "true",
    levelsBySkill: safeJson<Record<string, string[]>>(String(formData.get("levelsBySkill") ?? "{}")) ?? {},
  });
  if (!parsed.success) return { ok: false, error: "Check the scheme fields." };

  const membership = await prisma.membership.findFirst({
    where: { userId: user.id, role: { in: ["teacher", "admin"] } },
    orderBy: { role: "desc" },
  });
  if (!membership) return { ok: false, error: "You're not attached to a class yet." };
  const klass = await prisma.classGroup.findUniqueOrThrow({ where: { id: membership.classGroupId } });

  await prisma.levelScheme.create({
    data: {
      orgId: klass.orgId,
      name: parsed.data.name,
      levels: JSON.stringify(parsed.data.levels),
      perSkill: parsed.data.perSkill,
      levelsBySkill: JSON.stringify(parsed.data.levelsBySkill),
    },
  });
  return { ok: true };
}

export async function setDefaultSchemeAction(schemeId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.role !== "teacher" && user.role !== "admin") return { ok: false, error: "Teacher access required." };
  const membership = await prisma.membership.findFirst({ where: { userId: user.id } });
  if (!membership) return { ok: false, error: "Not attached to a class." };
  const klass = await prisma.classGroup.findUniqueOrThrow({ where: { id: membership.classGroupId } });

  // The scheme must belong to the teacher's own organization.
  const scheme = await prisma.levelScheme.findFirst({ where: { id: schemeId, orgId: klass.orgId } });
  if (!scheme) return { ok: false, error: "Scheme not found in your organization." };

  await prisma.levelScheme.updateMany({ where: { orgId: klass.orgId }, data: { isDefault: false } });
  await prisma.levelScheme.update({ where: { id: schemeId }, data: { isDefault: true } });
  await prisma.classGroup.update({ where: { id: klass.id }, data: { levelSchemeId: schemeId } });
  return { ok: true };
}

/* ---------- teacher settings (no learner goals â€” those are student-only) ---------- */

const teacherSettingsSchema = z.object({
  name: z.string().min(2),
  notifications: z.string().optional(),
});

export async function saveTeacherSettingsAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.role !== "teacher" && user.role !== "admin") return { ok: false, error: "Teacher access required." };
  const parsed = teacherSettingsSchema.safeParse({
    name: formData.get("name"),
    notifications: formData.get("notifications") ?? undefined,
  });
  if (!parsed.success) return { ok: false, error: "Check the form values." };

  await prisma.user.update({
    where: { id: user.id },
    data: { name: parsed.data.name },
  });
  return { ok: true };
}

/* ---------- item bank: keep, edit, delete and re-send items ---------- */

export async function saveItemBankAction(formData: FormData): Promise<{ ok: boolean; id?: string; error?: string }> {
  const user = await requireUser();
  if (user.role !== "teacher" && user.role !== "admin") return { ok: false, error: "Teacher access required." };

  const membership = await prisma.membership.findFirst({ where: { userId: user.id } });
  if (!membership) return { ok: false, error: "You're not attached to a class yet." };
  const klass = await prisma.classGroup.findUniqueOrThrow({ where: { id: membership.classGroupId } });

  const id = String(formData.get("id") ?? "");
  const aspect = String(formData.get("aspect") ?? "");
  const cefrLevel = String(formData.get("cefrLevel") ?? "B1");
  const skill = String(formData.get("skill") ?? "Reading");
  const rawFields = String(formData.get("fields") ?? "{}");

  if (!ASPECT_FIELDS[aspect as Aspect]) return { ok: false, error: "Unknown aspect." };
  let fields: Record<string, string>;
  try {
    fields = JSON.parse(rawFields) as Record<string, string>;
  } catch {
    return { ok: false, error: "Invalid item data." };
  }
  const required = ASPECT_FIELDS[aspect as Aspect].filter((f) => f.req);
  for (const f of required) {
    if (!(fields[f.id] ?? "").trim()) return { ok: false, error: `"${f.label}" is required for ${aspect}.` };
  }

  if (id) {
    const existing = await prisma.itemBankItem.findFirst({ where: { id, authorId: user.id } });
    if (!existing) return { ok: false, error: "Item not found." };
    await prisma.itemBankItem.update({
      where: { id },
      data: { aspect, fields: JSON.stringify(fields), cefrLevel, skill },
    });
    return { ok: true, id };
  }

  const created = await prisma.itemBankItem.create({
    data: { orgId: klass.orgId, authorId: user.id, aspect, fields: JSON.stringify(fields), cefrLevel, skill },
  });
  return { ok: true, id: created.id };
}

export async function deleteItemBankAction(itemId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.role !== "teacher" && user.role !== "admin") return { ok: false, error: "Teacher access required." };
  const existing = await prisma.itemBankItem.findFirst({ where: { id: itemId, authorId: user.id } });
  if (!existing) return { ok: false, error: "Item not found." };
  await prisma.itemBankItem.delete({ where: { id: itemId } });
  return { ok: true };
}

export async function sendItemsToLessonAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.role !== "teacher" && user.role !== "admin") return { ok: false, error: "Teacher access required." };

  const lessonId = String(formData.get("lessonId") ?? "");
  let ids: string[];
  try {
    ids = JSON.parse(String(formData.get("ids") ?? "[]")) as string[];
  } catch {
    return { ok: false, error: "Invalid selection." };
  }
  if (ids.length === 0) return { ok: false, error: "Select at least one item." };

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: { _count: { select: { items: true } } },
  });
  if (!lesson || lesson.authorId !== user.id) return { ok: false, error: "Lesson not found." };

  const bank = await prisma.itemBankItem.findMany({
    where: { id: { in: ids }, authorId: user.id, archived: false },
  });
  if (bank.length === 0) return { ok: false, error: "Items not found." };

  const start = lesson._count.items;
  await prisma.lessonItem.createMany({
    data: bank.map((item, i) => ({
      lessonId,
      aspect: item.aspect,
      fields: item.fields,
      cefrLevel: item.cefrLevel,
      skill: item.skill,
      sortOrder: start + i,
    })),
  });
  return { ok: true };
}

