import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { requireUser } from "@/lib/auth";
import { TestRunner } from "@/features/student/test-runner";

export default async function TestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;

  const assignment = await prisma.testAssignment.findFirst({
    where: { testId: id, classGroupId: user.classGroupId ?? undefined, status: "assigned" },
    include: { test: { include: { questions: { orderBy: { sortOrder: "asc" } } } } },
  });
  const test = assignment?.test ?? (await prisma.test.findUnique({ where: { id }, include: { questions: { orderBy: { sortOrder: "asc" } } } }));
  if (!test) notFound();

  return (
    <TestRunner
      test={{ id: test.id, title: test.title, instructions: test.instructions, timeLimitMin: test.timeLimitMin }}
      questions={test.questions.map((q) => ({
        id: q.id,
        type: q.type as never,
        prompt: q.prompt,
        passage: q.passage,
        skill: q.skill as never,
        cefrLevel: q.cefrLevel,
        points: q.points,
        options: JSON.parse(q.options) as string[],
        answer: q.answer,
      }))}
    />
  );
}
