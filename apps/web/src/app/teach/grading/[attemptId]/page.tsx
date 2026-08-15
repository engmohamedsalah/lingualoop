import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { GradingForm } from "@/features/teacher/grading/grading-form";

function parseAnswers(raw: string): Map<string, string> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Map();
    return new Map(parsed.flatMap((item): Array<[string, string]> => {
      if (!item || typeof item !== "object") return [];
      const candidate = item as Record<string, unknown>;
      return typeof candidate.questionId === "string" && typeof candidate.answer === "string"
        ? [[candidate.questionId, candidate.answer]]
        : [];
    }));
  } catch {
    return new Map();
  }
}

export default async function GradeAttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const actor = await requireTeachingContext();
  const { attemptId } = await params;
  const attempt = await prisma.testAttempt.findFirst({
    where: {
      id: attemptId,
      status: "completed",
      gradingStatus: { in: ["pending_manual", "graded"] },
      assignment: { classGroupId: actor.classGroupId, classGroup: { orgId: actor.orgId } },
    },
    include: {
      user: { select: { name: true, email: true } },
      test: { select: { title: true } },
      testVersion: { include: { questions: { orderBy: { sortOrder: "asc" } } } },
      manualGrades: true,
    },
  });
  if (!attempt?.testVersion) notFound();
  const answers = parseAnswers(attempt.answers);
  const gradeMap = new Map(attempt.manualGrades.map((grade) => [grade.questionId, grade]));
  const questions = attempt.testVersion.questions.flatMap((question) => {
    if (question.type === "mcq" || question.type === "gapFill") return [];
    const learnerAnswer = answers.get(question.id)?.trim() ?? "";
    if (!learnerAnswer) return [];
    const grade = gradeMap.get(question.id);
    return [{
      id: question.id,
      prompt: question.prompt,
      rubric: question.answer,
      learnerAnswer,
      points: question.points,
      skill: question.skill,
      grade: grade ? { points: grade.points, feedback: grade.feedback } : null,
    }];
  });
  if (questions.length === 0) notFound();

  return (
    <div className="flex flex-col gap-6">
      <Link href="/teach/grading" className="w-fit text-body-sm font-semibold text-primary">← Grading queue</Link>
      <header><h1 className="text-headline-md">{attempt.user.name}</h1><p className="text-body-sm text-on-surface-variant">{attempt.test.title} · attempt {attempt.attemptNumber} · objective score {attempt.score}/{attempt.maxScore}</p></header>
      <GradingForm attemptId={attempt.id} questions={questions} locked={attempt.gradingStatus === "graded"} />
    </div>
  );
}
