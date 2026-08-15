"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { CEFR_LEVELS } from "@lingualoop/types";
import { requireTeachingContext } from "@/lib/auth";
import { createNotification, createPrismaNotificationRepository } from "@/features/notifications/service";
import {
  addTeacherNote,
  changeMembershipStatus,
  createPrismaTeacherStudentsRepository,
  resetLearnerLevel,
  setLearnerLevel,
} from "./service";

const learnerIdSchema = z.string().min(1).max(100);
const skillSchema = z.enum(["Reading", "Listening", "Writing", "Speaking"]);
const levelSchema = z.enum(CEFR_LEVELS);
const statusSchema = z.enum(["active", "suspended", "removed"]);

export type StudentActionResult = { ok: true; message: string } | { ok: false; error: string };

function refreshStudentPaths(learnerId: string, classGroupId: string): void {
  revalidatePath("/teach/students");
  revalidatePath(`/teach/students/${learnerId}`);
  revalidatePath(`/teach/classes/${classGroupId}`);
  revalidatePath("/teach");
}

export async function addTeacherNoteAction(formData: FormData): Promise<StudentActionResult> {
  const parsed = z.object({
    learnerId: learnerIdSchema,
    body: z.string().trim().min(1).max(2_000),
  }).safeParse({ learnerId: formData.get("learnerId"), body: formData.get("body") });
  if (!parsed.success) return { ok: false, error: "Write a note between 1 and 2,000 characters." };
  const actor = await requireTeachingContext();
  const result = await addTeacherNote(
    createPrismaTeacherStudentsRepository(prisma),
    actor,
    parsed.data.learnerId,
    parsed.data.body,
  );
  if (!result.ok) return { ok: false, error: "This student is no longer available in the active class." };
  refreshStudentPaths(parsed.data.learnerId, actor.classGroupId);
  return { ok: true, message: "Private note added." };
}

export async function setLearnerLevelAction(formData: FormData): Promise<StudentActionResult> {
  const parsed = z.object({ learnerId: learnerIdSchema, skill: skillSchema, level: levelSchema }).safeParse({
    learnerId: formData.get("learnerId"),
    skill: formData.get("skill"),
    level: formData.get("level"),
  });
  if (!parsed.success) return { ok: false, error: "Choose a valid skill and CEFR level." };
  const actor = await requireTeachingContext();
  const result = await setLearnerLevel(
    createPrismaTeacherStudentsRepository(prisma),
    actor,
    parsed.data.learnerId,
    parsed.data.skill,
    parsed.data.level,
  );
  if (!result.ok) {
    return {
      ok: false,
      error: result.code === "progress_hidden"
        ? "This learner has hidden educational progress from teachers."
        : "This student is no longer available in the active class.",
    };
  }
  await createNotification(createPrismaNotificationRepository(prisma), {
    kind: "level_updated",
    recipientId: parsed.data.learnerId,
    skill: parsed.data.skill,
    level: parsed.data.level,
  });
  refreshStudentPaths(parsed.data.learnerId, actor.classGroupId);
  return { ok: true, message: `${parsed.data.skill} level set to ${parsed.data.level}.` };
}

export async function resetLearnerLevelAction(formData: FormData): Promise<StudentActionResult> {
  const parsed = z.object({ learnerId: learnerIdSchema, skill: skillSchema }).safeParse({
    learnerId: formData.get("learnerId"),
    skill: formData.get("skill"),
  });
  if (!parsed.success) return { ok: false, error: "Choose a valid skill." };
  const actor = await requireTeachingContext();
  const result = await resetLearnerLevel(
    createPrismaTeacherStudentsRepository(prisma),
    actor,
    parsed.data.learnerId,
    parsed.data.skill,
  );
  if (!result.ok) return { ok: false, error: "The teacher-set level could not be reset." };
  refreshStudentPaths(parsed.data.learnerId, actor.classGroupId);
  return { ok: true, message: `${parsed.data.skill} now follows assessed progress.` };
}

export async function changeMembershipStatusAction(formData: FormData): Promise<StudentActionResult> {
  const parsed = z.object({
    learnerId: learnerIdSchema,
    status: statusSchema,
    reason: z.string().trim().max(500).default(""),
  }).safeParse({
    learnerId: formData.get("learnerId"),
    status: formData.get("status"),
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "Check the requested access change and reason." };
  const actor = await requireTeachingContext();
  const result = await changeMembershipStatus(
    createPrismaTeacherStudentsRepository(prisma),
    actor,
    parsed.data.learnerId,
    parsed.data.status,
    parsed.data.reason,
  );
  if (!result.ok) {
    return {
      ok: false,
      error: result.code === "reason_required"
        ? "Give a reason before removing class access."
        : "This access change is no longer available. Refresh and try again.",
    };
  }
  const classGroup = await prisma.classGroup.findFirst({
    where: { id: actor.classGroupId, orgId: actor.orgId },
    select: { name: true },
  });
  if (classGroup) {
    await createNotification(createPrismaNotificationRepository(prisma), {
      kind: "membership_status_changed",
      recipientId: parsed.data.learnerId,
      className: classGroup.name,
      status: parsed.data.status,
    });
  }
  refreshStudentPaths(parsed.data.learnerId, actor.classGroupId);
  return { ok: true, message: `Class access changed to ${parsed.data.status}.` };
}
