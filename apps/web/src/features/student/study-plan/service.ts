export interface StudyPlan {
  overdueCount: number;
  dueCount: number;
  upcomingCount: number;
  actions: Array<{ label: string; detail: string; href: string }>;
}

export function buildStudyPlan(input: {
  now: Date;
  cards: Array<{ id: string; dueAt: Date }>;
  lessonCount: number;
  testCount: number;
}): StudyPlan {
  const startOfToday = new Date(input.now);
  startOfToday.setUTCHours(0, 0, 0, 0);
  const overdueCount = input.cards.filter((card) => card.dueAt < startOfToday).length;
  const dueCount = input.cards.filter((card) => card.dueAt <= input.now).length;
  const upcomingCount = input.cards.length - dueCount;
  const actions: StudyPlan["actions"] = [];
  if (dueCount > 0) {
    actions.push({
      label: "Review due items",
      detail: overdueCount > 0 ? `${overdueCount} overdue · ${dueCount} due now` : `${dueCount} due now`,
      href: "/app/review",
    });
  }
  if (input.lessonCount > 0) {
    actions.push({ label: "Continue lessons", detail: `${input.lessonCount} assigned`, href: "/app/lessons" });
  }
  if (input.testCount > 0) {
    actions.push({ label: "Complete tests", detail: `${input.testCount} available`, href: "/app/tests/history" });
  }
  return { overdueCount, dueCount, upcomingCount, actions };
}
