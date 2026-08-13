import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { requireUser } from "@/lib/auth";
import { TestRunner } from "@/features/student/test-runner";
import type { LearnerQuestionDto } from "@lingualoop/types";

export default async function TestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;

  // Students may only take a test through an assignment scoped to their class.
  const assignment = await prisma.testAssignment.findFirst({
    where: { testId: id, classGroupId: user.classGroupId ?? "__none__", status: "assigned" },
    include: { test: { include: { questions: { orderBy: { sortOrder: "asc" } } } } },
  });
  if (!assignment) notFound();
  const test = assignment.test;

  const questions: LearnerQuestionDto[] = test.questions.map((q) => ({
    id: q.id,
    type: q.type as never,
    prompt: q.prompt,
    passage: q.passage,
    skill: q.skill as never,
    cefrLevel: q.cefrLevel,
    points: q.points,
    options: JSON.parse(q.options) as string[],
  }));

  return (
    <TestRunner
      test={{ id: test.id, title: test.title, instructions: test.instructions, timeLimitMin: test.timeLimitMin }}
      questions={questions}
      attemptsAllowed={assignment.attemptsAllowed}
    />
  );
}
