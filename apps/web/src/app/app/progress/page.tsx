import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireUser } from "@/lib/auth";
import { CEFR_LEVELS, SKILL_COLORS } from "@lingualoop/types";

export default async function ProgressPage() {
  const user = await requireUser();
  const [overrides, snapshots, attempts] = await Promise.all([
    prisma.cefrOverride.findMany({ where: { userId: user.id } }),
    prisma.progressSnapshot.findMany({ where: { userId: user.id }, orderBy: { capturedAt: "desc" }, take: 40 }),
    prisma.testAttempt.findMany({
      where: { userId: user.id },
      orderBy: { completedAt: "desc" },
      take: 5,
      include: { test: true },
    }),
  ]);

  const overrideBySkill = new Map(overrides.map((o) => [o.skill, o]));
  const skills = ["Reading", "Listening", "Writing", "Speaking"] as const;
  const latestBySkill = new Map<string, string>();
  for (const s of snapshots) {
    if (!latestBySkill.has(s.skill)) latestBySkill.set(s.skill, s.level);
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Progress</h1>
        <p className="text-body-sm text-on-surface-variant">Your levels and recent test results.</p>
      </header>

      <GlassCard className="p-6">
        <h2 className="mb-4 text-title-sm">Skill breakdown</h2>
        <div className="space-y-5">
          {skills.map((skill) => {
            const override = overrideBySkill.get(skill);
            const level = override?.level ?? latestBySkill.get(skill) ?? null;
            const idx = level ? CEFR_LEVELS.indexOf(level as (typeof CEFR_LEVELS)[number]) : -1;
            const pct = idx >= 0 ? ((idx + 1) / CEFR_LEVELS.length) * 100 : 0;
            return (
              <div key={skill}>
                <div className="mb-1.5 flex items-center justify-between text-body-sm">
                  <span className="font-semibold">{skill}</span>
                  <span className="flex items-center gap-2">
                    {override && (
                      <span className="rounded-full bg-primary-container/20 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                        Teacher-set
                      </span>
                    )}
                    <span className="font-bold">{level ?? "Not set"}</span>
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full" style={{ background: `${SKILL_COLORS[skill]}1a` }}>
                  <div className="h-full rounded-full" style={{ background: SKILL_COLORS[skill], width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </GlassCard>

      <GlassCard className="p-6">
        <h2 className="mb-3 text-title-sm">Recent test results</h2>
        {attempts.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">No tests taken yet — check your Home for assigned tests.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-outline-variant/20">
            {attempts.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-body-md font-semibold">{a.test.title}</p>
                  <p className="text-body-sm text-on-surface-variant">{a.completedAt?.toLocaleDateString()}</p>
                </div>
                <span className="rounded-full bg-tertiary/10 px-3 py-1 text-body-sm font-bold text-tertiary">
                  {a.score}/{a.maxScore}
                </span>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
    </div>
  );
}
