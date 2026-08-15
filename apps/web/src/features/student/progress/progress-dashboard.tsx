import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import { CEFR_LEVELS, SKILL_COLORS, type Skill } from "@lingualoop/types";
import type { DerivedLearnerProgress } from "./service";

export function ProgressDashboard({ progress }: { progress: DerivedLearnerProgress }) {
  const skills: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];
  const maxActivity = Math.max(1, ...progress.activity.map((day) => day.count));
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Earned XP", progress.xp],
          ["Day streak", progress.streakDays],
          ["Reviews", progress.practiceAttempts],
          ["Due now", progress.dueCards],
        ].map(([label, value]) => <GlassCard key={label} className="p-5 text-center"><p className="text-headline-md font-bold text-primary">{value}</p><p className="text-body-sm text-on-surface-variant">{label}</p></GlassCard>)}
      </div>

      <GlassCard className="p-6">
        <h2 className="mb-4 text-title-sm">Skill levels</h2>
        <div className="space-y-5">
          {skills.map((skill) => {
            const result = progress.levels[skill];
            const index = result.level ? CEFR_LEVELS.indexOf(result.level as (typeof CEFR_LEVELS)[number]) : -1;
            const percent = index >= 0 ? ((index + 1) / CEFR_LEVELS.length) * 100 : 0;
            return (
              <div key={skill}>
                <div className="mb-1.5 flex items-center justify-between text-body-sm">
                  <span className="font-semibold">{skill}</span>
                  <span>
                    <span className="mr-2 rounded-full bg-primary-container/20 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                      {result.provenance === "none" ? "Not assessed yet" : result.provenance}
                    </span>
                    <strong>{result.level ?? "—"}</strong>
                  </span>
                </div>
                {result.provenance === "none" ? (
                  <p className="rounded-lg bg-surface-container-low px-3 py-2 text-body-sm text-on-surface-variant">
                    Complete placement or ask your teacher for an assessment.
                  </p>
                ) : (
                  <div className="h-3 overflow-hidden rounded-full" style={{ background: `${SKILL_COLORS[skill]}1a` }}>
                    <div className="h-full rounded-full" style={{ background: SKILL_COLORS[skill], width: `${percent}%` }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {skills.every((skill) => progress.levels[skill].provenance === "none") ? <Link href="/app/placement" className="mt-5 inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Start placement</Link> : null}
      </GlassCard>

      <GlassCard className="p-6">
        <div className="flex items-center justify-between"><h2 className="text-title-sm">Last 7 days</h2><p className="text-body-sm text-on-surface-variant">Tests, lessons, and reviews</p></div>
        <div className="mt-5 flex h-36 items-end gap-2" role="img" aria-label="Seven-day learning activity">
          {progress.activity.map((day) => <div key={day.day} className="flex flex-1 flex-col items-center gap-2"><span className="text-[11px] font-semibold">{day.count}</span><div className="w-full rounded-t-md bg-tertiary" style={{ height: `${Math.max(4, (day.count / maxActivity) * 96)}px` }} /><span className="text-[10px] text-on-surface-variant">{day.day.slice(5)}</span></div>)}
        </div>
      </GlassCard>

      <GlassCard className="p-6">
        <h2 className="text-title-sm">Evidence summary</h2>
        <p className="mt-2 text-body-sm text-on-surface-variant">{progress.completedLessons} completed lesson{progress.completedLessons === 1 ? "" : "s"} · {progress.completedTests} completed test{progress.completedTests === 1 ? "" : "s"}{progress.averageTestPercent === null ? "" : ` · ${progress.averageTestPercent}% average`}</p>
        <div className="mt-4 flex flex-wrap gap-4 text-body-sm font-semibold text-primary"><Link href="/app/tests/history">Test evidence →</Link><Link href="/app/review">Practice evidence →</Link></div>
      </GlassCard>
    </div>
  );
}
