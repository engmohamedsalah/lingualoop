import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge, SkillBadge } from "@lingualoop/ui";
import type { Skill } from "@lingualoop/types";
import { requireRole } from "@/lib/auth";
import { decodeSkills } from "@/features/content/decoders";

export default async function LessonsPage() {
  const user = await requireRole("learner");
  const now = new Date();
  const deliveries = await prisma.lessonDelivery.findMany({
    where: {
      learnerId: user.id,
      status: { not: "cancelled" },
      assignment: {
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
          lessonVersion: { include: { _count: { select: { items: true } } } },
        },
      },
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <div><h1 className="text-headline-md">My lessons</h1><p className="text-body-sm text-on-surface-variant">Assigned lessons available in your active class.</p></div>
        <Link href="/app/capture" className="rounded-xl bg-primary-container px-4 py-2.5 text-label-caps font-semibold text-on-primary-container shadow-pop">+ Add session</Link>
      </header>
      {deliveries.length === 0 ? (
        <GlassCard className="p-10 text-center"><h2 className="text-title-sm">No assigned lessons</h2><p className="mt-2 text-body-sm text-on-surface-variant">Published content appears here after your teacher assigns it to you.</p></GlassCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {deliveries.flatMap((delivery) => {
            const version = delivery.assignment.lessonVersion;
            if (!version) return [];
            const skills = decodeSkills(version.skills).value;
            return [(
              <Link key={delivery.id} href={`/app/lessons/${delivery.assignment.lesson.id}`} className="group">
                <GlassCard className="flex h-full flex-col gap-3 p-5 transition-transform group-hover:-translate-y-0.5">
                  <div className="flex items-start justify-between gap-2"><h3 className="text-title-sm leading-tight group-hover:text-primary">{version.title}</h3><LevelBadge level={version.cefrLevel} /></div>
                  <p className="line-clamp-2 text-body-sm text-on-surface-variant">{version.description}</p>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-2">{skills.map((skill) => <SkillBadge key={skill} skill={skill as Skill} />)}<span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-[11px] font-bold text-on-surface-variant">{version._count.items} items</span></div>
                  <p className="text-[11px] text-on-surface-variant">Version {version.versionNumber} · {delivery.status}</p>
                </GlassCard>
              </Link>
            )];
          })}
        </div>
      )}
    </div>
  );
}
