import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { createPrismaPracticeRepository, getDueCards } from "@/features/student/practice/service";

export default async function ReviewQueuePage() {
  const user = await requireRole("learner");
  const cards = await getDueCards(createPrismaPracticeRepository(prisma), { userId: user.id, now: new Date(), limit: 50 });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Review queue</h1>
        <p className="text-body-sm text-on-surface-variant">Practice what is due now. Your ratings schedule the next review.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/app/practice/writing/new"><GlassCard className="p-5"><h2 className="text-title-sm">Writing practice</h2><p className="mt-1 text-body-sm text-on-surface-variant">Write, save, and get AI-assisted or deterministic fallback feedback.</p></GlassCard></Link>
        <Link href="/app/practice/speaking/new"><GlassCard className="p-5"><h2 className="text-title-sm">Speaking practice</h2><p className="mt-1 text-body-sm text-on-surface-variant">Record with consent or use an editable transcript fallback.</p></GlassCard></Link>
      </div>
      {cards.length === 0 ? (
        <GlassCard className="p-10 text-center">
          <h2 className="text-title-sm">You are caught up</h2>
          <p className="mt-2 text-body-sm text-on-surface-variant">Capture a session or check your study plan for another activity.</p>
          <Link href="/app/study-plan" className="mt-4 inline-block font-semibold text-primary hover:underline">Open study plan →</Link>
        </GlassCard>
      ) : (
        <div className="grid gap-3">
          {cards.map(({ card, prompt }, index) => (
            <Link key={card.id} href={`/app/practice/${card.id}`}>
              <GlassCard className="flex items-center justify-between gap-4 p-5 transition-transform hover:-translate-y-0.5">
                <div className="min-w-0">
                  <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">{index + 1} · {prompt.aspect}</p>
                  <h2 className="truncate text-title-sm">{prompt.front}</h2>
                  <p className="text-body-sm text-on-surface-variant">{prompt.skill} · {prompt.cefrLevel}</p>
                </div>
                <span className="font-semibold text-primary">Practice →</span>
              </GlassCard>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
