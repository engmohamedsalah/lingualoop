import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireRole } from "@/lib/auth";
import { findAccessibleAssignment } from "@/features/student/assessment-policy";
import { decodeItemFields } from "@/features/content/decoders";
import { CompleteLessonButton } from "@/features/student/complete-lesson-button";
import { LessonPreview } from "@/features/content/lesson-preview";

export default async function LessonDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("learner");
  const { id } = await params;
  const now = new Date();
  const delivery = await prisma.lessonDelivery.findFirst({
    where: {
      learnerId: user.id,
      status: { not: "cancelled" },
      assignment: {
        lessonId: id,
        classGroupId: user.classGroupId,
        status: "assigned",
        lessonVersion: { status: "published" },
        AND: [
          { OR: [{ availableAt: null }, { availableAt: { lte: now } }] },
          { OR: [{ dueDate: null }, { dueDate: { gte: now } }] },
        ],
      },
    },
    orderBy: { assignment: { assignedAt: "desc" } },
    include: {
      assignment: {
        include: {
          lesson: { select: { id: true } },
          lessonVersion: {
            include: {
              items: { orderBy: { sortOrder: "asc" } },
              resources: { orderBy: { sortOrder: "asc" } },
            },
          },
        },
      },
    },
  });
  const lesson = delivery?.assignment.lessonVersion;
  if (!delivery || !lesson) notFound();
  if (delivery.status === "assigned") {
    await prisma.lessonDelivery.updateMany({
      where: { id: delivery.id, learnerId: user.id, status: "assigned" },
      data: { status: "opened", openedAt: now },
    });
  }

  const previewItems = lesson.items.map((item) => {
    const fields = decodeItemFields(item.fields).value;
    return {
      id: item.id,
      aspect: item.aspect,
      label: fields.f1 ?? item.aspect,
      detail: [fields.f2, fields.f3].filter(Boolean).join(" · ") || null,
      skill: item.skill,
    };
  });
  const testAssignment = await findAccessibleAssignment(prisma, {
    userId: user.id,
    classGroupId: user.classGroupId,
    lessonId: id,
    now,
  });

  return (
    <div className="flex flex-col gap-6">
      <Link href="/app/lessons" className="w-fit text-body-sm font-semibold text-on-surface-variant hover:text-primary">← My lessons</Link>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-tertiary/10 px-4 py-3 text-body-sm">
        <span className="font-semibold text-tertiary">Assigned version {lesson.versionNumber}</span>
        {testAssignment ? <Link href={`/app/tests/${testAssignment.test.id}`} className="rounded-xl bg-primary px-4 py-2.5 font-semibold text-on-primary">Take attached test: {testAssignment.test.title}</Link> : null}
      </div>
      <LessonPreview
        title={lesson.title}
        description={lesson.description}
        objective={lesson.objective}
        cefrLevel={lesson.cefrLevel}
        items={previewItems}
        resources={lesson.resources.map((resource) => ({ id: resource.id, title: resource.title, url: resource.url }))}
      />
      <GlassCard className="p-6">
        <h2 className="text-title-sm">Finished this lesson?</h2>
        <p className="mb-4 mt-1 text-body-sm text-on-surface-variant">Mark it complete so you and your teacher can track progress.</p>
        <CompleteLessonButton deliveryId={delivery.id} completed={delivery.status === "completed"} />
      </GlassCard>
    </div>
  );
}
