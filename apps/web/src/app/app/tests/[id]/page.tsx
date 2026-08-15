import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { TestRunner } from "@/features/student/test-runner";
import { findAccessibleAssignment } from "@/features/student/assessment-policy";
import type { LearnerQuestionDto } from "@lingualoop/types";

export default async function TestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("learner");
  const { id } = await params;

  const assignment = await findAccessibleAssignment(prisma, {
    userId: user.id,
    classGroupId: user.classGroupId,
    testId: id,
    now: new Date(),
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
    />
  );
}
