import type { LeaderboardRow } from "@lingualoop/types";

const eventPoints: Record<string, number> = {
  practice_completed: 10,
  writing_completed: 15,
  speaking_completed: 15,
  lesson_completed: 50,
  test_completed: 100,
};

export function buildLeaderboard(input: {
  learners: Array<{ id: string; name: string; visible: boolean; status: string }>;
  events: Array<{ userId: string; kind: string }>;
  currentUserId: string | null;
}): LeaderboardRow[] {
  const points = new Map<string, number>();
  for (const event of input.events) points.set(event.userId, (points.get(event.userId) ?? 0) + (eventPoints[event.kind] ?? 0));
  const eligible = input.learners
    .filter((learner) => learner.status === "active" && (learner.visible || learner.id === input.currentUserId))
    .map((learner) => ({ learner, points: points.get(learner.id) ?? 0 }))
    .sort((left, right) => right.points - left.points || left.learner.name.localeCompare(right.learner.name) || left.learner.id.localeCompare(right.learner.id));
  let previousPoints: number | null = null;
  let rank = 0;
  return eligible.map((entry, index) => {
    if (entry.points !== previousPoints) rank = index + 1;
    previousPoints = entry.points;
    const own = entry.learner.id === input.currentUserId;
    return { learnerId: entry.learner.id, displayName: entry.learner.visible ? entry.learner.name : "You (private)", points: entry.points, rank, isCurrentUser: own };
  });
}
