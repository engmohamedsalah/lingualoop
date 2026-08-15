"use server";

import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { suggestLessonContent } from "@lingualoop/ai";
import type { Aspect, QuestionType, TeacherPrepSuggestion } from "@lingualoop/types";
import { ASPECT_FIELDS } from "@lingualoop/types";
import { requireTeachingContext } from "@/lib/auth";
import { aiDeps } from "@/lib/ai-deps";
import { createPrismaLessonEditRepository, updateOwnedLesson } from "./lesson-service";
import { createPrismaTestEditRepository, updateOwnedTest } from "./test-service";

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
  await requireTeachingContext();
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
  resources: z.array(z.object({
    url: z.string().url().refine((value) => value.startsWith("https://") || value.startsWith("http://")),
    title: z.string().max(200),
  })).default([]),
  publish: z.boolean().default(true),
});

export type CreateLessonResult = { ok: true; id: string; published: boolean } | { ok: false; error: string };

function parseLessonForm(formData: FormData) {
  return lessonSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    objective: formData.get("objective"),
    cefrLevel: formData.get("cefrLevel") ?? "B1",
    skills: safeJson<string[]>(String(formData.get("skills") ?? "[]")) ?? [],
    items: safeJson<Array<z.infer<typeof itemSchema>>>(String(formData.get("items") ?? "[]")) ?? [],
    resources: safeJson<Array<{ url: string; title: string }>>(String(formData.get("resources") ?? "[]")) ?? [],
    publish: formData.get("publish") !== "false",
  });
}

export async function createLessonAction(formData: FormData): Promise<CreateLessonResult> {
  const user = await requireTeachingContext();

  const parsed = parseLessonForm(formData);
  if (!parsed.success) return { ok: false, error: "Check the lesson fields." };
  if (parsed.data.items.length === 0) return { ok: false, error: "Add at least one item." };

  const lesson = await prisma.lesson.create({
    data: {
      orgId: user.orgId,
      authorId: user.id,
      classGroupId: user.classGroupId,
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
      resources: { create: parsed.data.resources.map((resource) => ({ url: resource.url, title: resource.title })) },
      versions: {
        create: {
          versionNumber: 1,
          status: parsed.data.publish ? "published" : "draft",
          title: parsed.data.title,
          description: parsed.data.description,
          objective: parsed.data.objective,
          cefrLevel: parsed.data.cefrLevel,
          skills: JSON.stringify(parsed.data.skills),
          createdById: user.id,
          publishedAt: parsed.data.publish ? new Date() : null,
          items: {
            create: parsed.data.items.map((item, sortOrder) => ({
              aspect: item.aspect,
              fields: JSON.stringify(item.fields),
              cefrLevel: item.cefrLevel,
              skill: item.skill,
              sortOrder,
            })),
          },
          resources: {
            create: parsed.data.resources.map((resource, sortOrder) => ({ ...resource, kind: "link", sortOrder })),
          },
        },
      },
    },
  });

  return { ok: true, id: lesson.id, published: parsed.data.publish };
}

export async function updateLessonAction(formData: FormData): Promise<CreateLessonResult> {
  const user = await requireTeachingContext();
  const lessonId = z.string().min(1).max(100).safeParse(formData.get("lessonId"));
  const parsed = parseLessonForm(formData);
  if (!lessonId.success || !parsed.success) return { ok: false, error: "Check the lesson fields." };

  const result = await updateOwnedLesson(createPrismaLessonEditRepository(prisma), {
    scope: { teacherId: user.id, orgId: user.orgId, classGroupId: user.classGroupId },
    lessonId: lessonId.data,
    title: parsed.data.title,
    description: parsed.data.description,
    objective: parsed.data.objective,
    cefrLevel: parsed.data.cefrLevel,
    skills: parsed.data.skills,
    items: parsed.data.items,
    resources: parsed.data.resources,
    publish: parsed.data.publish,
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.code === "lesson_not_found" ? "Lesson not found in your school." : "Add at least one item.",
    };
  }

  return { ok: true, id: result.id, published: result.published };
}

/* ---------- test builder ---------- */

const skillSchema = z.enum(["Reading", "Listening", "Writing", "Speaking"]);

const questionSchema = z.object({
  type: z.enum(["mcq", "gapFill", "reading", "writing", "listening"]),
  prompt: z.string().min(1),
  passage: z.string().optional().default(""),
  skill: skillSchema.default("Reading"),
  cefrLevel: z.string().default("B1"),
  points: z.number().int().min(1).default(1),
  options: z.array(z.string().max(500)).max(20).default([]).transform((options) => options.map((option) => option.trim()).filter(Boolean)),
  answer: z.string().max(10_000).default(""),
}).superRefine((question, context) => {
  if (question.type === "mcq" && (question.options.length < 2 || !question.options.includes(question.answer.trim()))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["answer"], message: "Choose a correct option." });
  }
  if ((question.type === "gapFill" || question.type === "writing") && !question.answer.trim()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["answer"], message: "An answer or rubric is required." });
  }
});

const testSchema = z.object({
  title: z.string().min(2),
  instructions: z.string().optional().default(""),
  cefrLevel: z.string().default("B1"),
  timeLimitMin: z.number().int().min(1).max(180).default(10),
  shuffle: z.boolean().default(false),
  questions: z.array(questionSchema).min(1),
  publish: z.boolean().default(true),
});

export type CreateTestResult = { ok: true; id: string; published: boolean } | { ok: false; error: string };

function parseTestForm(formData: FormData) {
  return testSchema.safeParse({
    title: formData.get("title"),
    instructions: formData.get("instructions"),
    cefrLevel: formData.get("cefrLevel") ?? "B1",
    timeLimitMin: Number(formData.get("timeLimitMin") ?? 10),
    shuffle: formData.get("shuffle") === "true",
    questions: safeJson<Array<z.infer<typeof questionSchema>>>(String(formData.get("questions") ?? "[]")) ?? [],
    publish: formData.get("publish") !== "false",
  });
}

export async function createTestAction(formData: FormData): Promise<CreateTestResult> {
  const user = await requireTeachingContext();

  const parsed = parseTestForm(formData);
  if (!parsed.success) return { ok: false, error: "Check the test fields and questions." };

  const test = await prisma.test.create({
    data: {
      orgId: user.orgId,
      authorId: user.id,
      title: parsed.data.title,
      instructions: parsed.data.instructions,
      cefrLevel: parsed.data.cefrLevel,
      timeLimitMin: parsed.data.timeLimitMin,
      shuffle: parsed.data.shuffle,
      status: parsed.data.publish ? "published" : "draft",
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
      versions: {
        create: {
          versionNumber: 1,
          status: parsed.data.publish ? "published" : "draft",
          title: parsed.data.title,
          instructions: parsed.data.instructions,
          cefrLevel: parsed.data.cefrLevel,
          timeLimitMin: parsed.data.timeLimitMin,
          shuffle: parsed.data.shuffle,
          createdById: user.id,
          publishedAt: parsed.data.publish ? new Date() : null,
          questions: {
            create: parsed.data.questions.map((question, sortOrder) => ({
              type: question.type,
              prompt: question.prompt,
              passage: question.passage,
              skill: question.skill,
              cefrLevel: question.cefrLevel,
              points: question.points,
              sortOrder,
              options: JSON.stringify(question.options),
              answer: question.answer,
            })),
          },
        },
      },
    },
  });

  return { ok: true, id: test.id, published: parsed.data.publish };
}

export async function updateTestAction(formData: FormData): Promise<CreateTestResult> {
  const user = await requireTeachingContext();
  const testId = z.string().min(1).max(100).safeParse(formData.get("testId"));
  const parsed = parseTestForm(formData);
  if (!testId.success || !parsed.success) return { ok: false, error: "Check the test fields and questions." };

  const result = await updateOwnedTest(createPrismaTestEditRepository(prisma), {
    scope: { teacherId: user.id, orgId: user.orgId },
    testId: testId.data,
    title: parsed.data.title,
    instructions: parsed.data.instructions,
    cefrLevel: parsed.data.cefrLevel,
    timeLimitMin: parsed.data.timeLimitMin,
    shuffle: parsed.data.shuffle,
    questions: parsed.data.questions,
    publish: parsed.data.publish,
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.code === "test_not_found" ? "Test not found in your school." : "Check each question and answer.",
    };
  }
  return { ok: true, id: result.id, published: result.published };
}

/* ---------- level schemes ---------- */
const schemeSchema = z.object({
  name: z.string().min(2),
  levels: z.array(z.string().min(1)).min(2),
  perSkill: z.boolean().default(false),
  levelsBySkill: z.record(z.string(), z.array(z.string())).default({}),
});

export async function createLevelSchemeAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const user = await requireTeachingContext();

  const parsed = schemeSchema.safeParse({
    name: formData.get("name"),
    levels: safeJson<string[]>(String(formData.get("levels") ?? "[]")) ?? [],
    perSkill: formData.get("perSkill") === "true",
    levelsBySkill: safeJson<Record<string, string[]>>(String(formData.get("levelsBySkill") ?? "{}")) ?? {},
  });
  if (!parsed.success) return { ok: false, error: "Check the scheme fields." };

  await prisma.levelScheme.create({
    data: {
      orgId: user.orgId,
      name: parsed.data.name,
      levels: JSON.stringify(parsed.data.levels),
      perSkill: parsed.data.perSkill,
      levelsBySkill: JSON.stringify(parsed.data.levelsBySkill),
    },
  });
  return { ok: true };
}

export async function setDefaultSchemeAction(schemeId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireTeachingContext();

  // The scheme must belong to the teacher's own organization.
  const scheme = await prisma.levelScheme.findFirst({ where: { id: schemeId, orgId: user.orgId } });
  if (!scheme) return { ok: false, error: "Scheme not found in your organization." };

  await prisma.levelScheme.updateMany({ where: { orgId: user.orgId }, data: { isDefault: false } });
  await prisma.levelScheme.update({ where: { id: schemeId }, data: { isDefault: true } });
  await prisma.classGroup.update({ where: { id: user.classGroupId }, data: { levelSchemeId: schemeId } });
  return { ok: true };
}

/* ---------- teacher settings (no learner goals â€” those are student-only) ---------- */

const teacherSettingsSchema = z.object({
  name: z.string().min(2),
});

export async function saveTeacherSettingsAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const user = await requireTeachingContext();
  const parsed = teacherSettingsSchema.safeParse({
    name: formData.get("name"),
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
  const user = await requireTeachingContext();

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
    const existing = await prisma.itemBankItem.findFirst({ where: { id, authorId: user.id, orgId: user.orgId } });
    if (!existing) return { ok: false, error: "Item not found." };
    await prisma.itemBankItem.update({
      where: { id },
      data: { aspect, fields: JSON.stringify(fields), cefrLevel, skill },
    });
    return { ok: true, id };
  }

  const created = await prisma.itemBankItem.create({
    data: { orgId: user.orgId, authorId: user.id, aspect, fields: JSON.stringify(fields), cefrLevel, skill },
  });
  return { ok: true, id: created.id };
}

export async function deleteItemBankAction(itemId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireTeachingContext();
  const existing = await prisma.itemBankItem.findFirst({ where: { id: itemId, authorId: user.id, orgId: user.orgId } });
  if (!existing) return { ok: false, error: "Item not found." };
  await prisma.itemBankItem.delete({ where: { id: itemId } });
  return { ok: true };
}

export async function sendItemsToLessonAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const user = await requireTeachingContext();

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
  if (!lesson || lesson.authorId !== user.id || lesson.orgId !== user.orgId) return { ok: false, error: "Lesson not found." };

  const bank = await prisma.itemBankItem.findMany({
    where: { id: { in: ids }, authorId: user.id, orgId: user.orgId, archived: false },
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
