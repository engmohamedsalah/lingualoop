import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { buildLeaderboard } from "@/features/teacher/leaderboard/service";

export default async function TeacherLeaderboardPage() {
  const user = await requireTeachingContext();
  const memberships = await prisma.membership.findMany({ where: { classGroupId: user.classGroupId, role: "learner" }, include: { user: { select: { id: true, name: true, leaderboardVisible: true } } } });
  const learnerIds = memberships.map((membership) => membership.userId);
  const events = await prisma.learningEvent.findMany({ where: { userId: { in: learnerIds } }, select: { userId: true, kind: true } });
  const rows = buildLeaderboard({ learners: memberships.map((membership) => ({ id: membership.user.id, name: membership.user.name, visible: membership.user.leaderboardVisible, status: membership.status })), events, currentUserId: null });
  return <div className="flex flex-col gap-6"><header><h1 className="text-headline-md">Class leaderboard</h1><p className="text-body-sm text-on-surface-variant">Points are derived from learning events. Learners who opt out are not listed by name.</p></header>{rows.length === 0 ? <GlassCard className="p-8 text-center">No opted-in learner activity yet.</GlassCard> : <GlassCard className="overflow-hidden"><table className="w-full text-left text-body-sm"><thead className="bg-surface-container"><tr><th className="p-4">Rank</th><th className="p-4">Learner</th><th className="p-4">Evidence points</th></tr></thead><tbody>{rows.map((row) => <tr key={row.learnerId} className="border-t border-outline-variant/20"><td className="p-4 font-bold">#{row.rank}</td><td className="p-4 font-semibold">{row.displayName}</td><td className="p-4">{row.points}</td></tr>)}</tbody></table></GlassCard>}</div>;
}
