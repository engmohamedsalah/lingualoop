"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { createNotification, createPrismaNotificationRepository } from "@/features/notifications/service";
import {
  cancelAssignment,
  createAssignment,
  createPrismaAssignmentManagementRepository,
  createPrismaAssignmentRepository,
  updateAssignmentWindow,
} from "./service";

const assignmentSchema = z.object({
  kind: z.enum(["lesson", "test"]),
  versionId: z.string().min(1).max(100),
  targetKind: z.enum(["class", "learners"]),
  learnerIds: z.array(z.string().min(1).max(100)).max(500),
  availableAt: z.string().max(100).nullable(),
  dueAt: z.string().max(100).nullable(),
  attemptsAllowed: z.number().int().min(1).max(10),
  idempotencyKey: z.string().min(8).max(100),
});

export type AssignmentActionResult = { ok: true; message: string } | { ok: false; message: string };

export async function createAssignmentAction(formData: FormData): Promise<AssignmentActionResult> {
  const actor = await requireTeachingContext();
  const parsed = assignmentSchema.safeParse({
    kind: formData.get("kind"),
    versionId: formData.get("versionId"),
    targetKind: formData.get("targetKind"),
    learnerIds: parseStringArray(formData.get("learnerIds")),
    availableAt: optionalString(formData.get("availableAt")),
    dueAt: optionalString(formData.get("dueAt")),
    attemptsAllowed: Number(formData.get("attemptsAllowed") ?? 1),
    idempotencyKey: formData.get("idempotencyKey"),
  });
  if (!parsed.success) return { ok: false, message: "Check the assignment details." };

  const result = await createAssignment(createPrismaAssignmentRepository(prisma), {
    actor,
    content: parsed.data.kind === "lesson"
      ? { kind: "lesson", versionId: parsed.data.versionId }
      : { kind: "test", versionId: parsed.data.versionId, attemptsAllowed: parsed.data.attemptsAllowed },
    target: parsed.data.targetKind === "class"
      ? { kind: "class", classGroupId: actor.classGroupId }
      : { kind: "learners", classGroupId: actor.classGroupId, learnerIds: parsed.data.learnerIds },
    window: { availableAt: parsed.data.availableAt, dueAt: parsed.data.dueAt },
    idempotencyKey: parsed.data.idempotencyKey,
  });
  if (!result.ok) {
    const messages = {
      invalid_scope: "The selected class is outside your current school.",
      invalid_window: "The due date must be later than the available date.",
      invalid_recipients: "Select at least one active student from this class.",
      content_not_found: "Choose one of your published content versions.",
      invalid_request: "Refresh the page and try again.",
    } as const;
    return { ok: false, message: messages[result.code] };
  }

  if (!result.replayed) {
    const repository = createPrismaNotificationRepository(prisma);
    if (parsed.data.kind === "lesson") {
      const assignment = await prisma.lessonAssignment.findUniqueOrThrow({
        where: { id: result.assignmentId },
        include: { lesson: { select: { id: true, title: true } }, deliveries: { select: { learnerId: true } } },
      });
      await Promise.all(assignment.deliveries.map(({ learnerId }) => createNotification(repository, {
        kind: "lesson_assigned",
        recipientId: learnerId,
        lessonId: assignment.lesson.id,
        title: assignment.lesson.title,
      })));
    } else {
      const assignment = await prisma.testAssignment.findUniqueOrThrow({
        where: { id: result.assignmentId },
        include: { test: { select: { id: true, title: true } }, deliveries: { select: { learnerId: true } } },
      });
      await Promise.all(assignment.deliveries.map(({ learnerId }) => createNotification(repository, {
        kind: "test_assigned",
        recipientId: learnerId,
        testId: assignment.test.id,
        title: assignment.test.title,
      })));
    }
  }

  revalidatePath("/teach/assignments");
  revalidatePath("/app");
  return {
    ok: true,
    message: result.replayed
      ? "This assignment was already created."
      : `Assigned to ${result.recipientCount} student${result.recipientCount === 1 ? "" : "s"}.`,
  };
}

const managementSchema = z.object({
  kind: z.enum(["lesson", "test"]),
  assignmentId: z.string().min(1).max(100),
});

export async function updateAssignmentWindowAction(formData: FormData): Promise<AssignmentActionResult> {
  const actor = await requireTeachingContext();
  const command = managementSchema.safeParse({ kind: formData.get("kind"), assignmentId: formData.get("assignmentId") });
  if (!command.success) return { ok: false, message: "Assignment not found." };
  const result = await updateAssignmentWindow(createPrismaAssignmentManagementRepository(prisma), {
    actor,
    kind: command.data.kind,
    assignmentId: command.data.assignmentId,
    window: {
      availableAt: optionalString(formData.get("availableAt")),
      dueAt: optionalString(formData.get("dueAt")),
    },
  });
  if (!result.ok) {
    return { ok: false, message: result.code === "invalid_window" ? "The due date must be later than the available date." : "Assignment not found." };
  }
  revalidatePath("/teach/assignments");
  revalidatePath("/app");
  return { ok: true, message: "Assignment window updated." };
}

export async function cancelAssignmentAction(formData: FormData): Promise<AssignmentActionResult> {
  const actor = await requireTeachingContext();
  const command = managementSchema.safeParse({ kind: formData.get("kind"), assignmentId: formData.get("assignmentId") });
  if (!command.success) return { ok: false, message: "Assignment not found." };
  const result = await cancelAssignment(createPrismaAssignmentManagementRepository(prisma), {
    actor,
    kind: command.data.kind,
    assignmentId: command.data.assignmentId,
  });
  if (!result.ok) return { ok: false, message: "Assignment not found or already cancelled." };
  revalidatePath("/teach/assignments");
  revalidatePath("/app");
  return { ok: true, message: "Assignment cancelled. Completed learner work was preserved." };
}

function optionalString(value: FormDataEntryValue | null): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text || null;
}

function parseStringArray(value: FormDataEntryValue | null): string[] {
  try {
    const parsed: unknown = JSON.parse(typeof value === "string" ? value : "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}
