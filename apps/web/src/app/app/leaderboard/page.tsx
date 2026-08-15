import { Button, GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { buildLeaderboard } from "@/features/teacher/leaderboard/service";
import { updateLeaderboardVisibilityAction } from "@/features/teacher/leaderboard/actions";

export default async function LearnerLeaderboardPage() {
  const user = await requireRole("learner");
  const memberships = await prisma.membership.findMany({ where: { classGroupId: user.classGroupId, role: "learner" }, include: { user: { select: { id: true, name: true, leaderboardVisible: true } } } });
  const learnerIds = memberships.map((membership) => membership.userId);
  const [events, current] = await Promise.all([prisma.learningEvent.findMany({ where: { userId: { in: learnerIds } }, select: { userId: true, kind: true } }), prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { leaderboardVisible: true } })]);
  const rows = buildLeaderboard({ learners: memberships.map((membership) => ({ id: membership.user.id, name: membership.user.name, visible: membership.user.leaderboardVisible, status: membership.status })), events, currentUserId: user.id });
  return <div className="flex flex-col gap-6"><header><h1 className="text-headline-md">Class leaderboard</h1><p className="text-body-sm text-on-surface-variant">Friendly motivation based on saved practice evidence.</p></header><GlassCard className="p-5"><form action={updateLeaderboardVisibilityAction} className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Leaderboard privacy</h2><p className="text-body-sm text-on-surface-variant">{current.leaderboardVisible ? "Classmates can see your name and evidence points." : "Only you can see your private row; classmates and teachers do not see your name."}</p></div><input type="hidden" name="visible" value={String(!current.leaderboardVisible)} /><Button type="submit" variant="soft">{current.leaderboardVisible ? "Hide me" : "Join leaderboard"}</Button></form></GlassCard><GlassCard className="overflow-hidden"><table className="w-full text-left text-body-sm"><thead className="bg-surface-container"><tr><th className="p-4">Rank</th><th className="p-4">Learner</th><th className="p-4">Points</th></tr></thead><tbody>{rows.map((row) => <tr key={row.learnerId} className={`border-t border-outline-variant/20 ${row.isCurrentUser ? "font-bold" : ""}`}><td className="p-4">#{row.rank}</td><td className="p-4">{row.displayName}{row.isCurrentUser ? " (you)" : ""}</td><td className="p-4">{row.points}</td></tr>)}</tbody></table></GlassCard></div>;
}
