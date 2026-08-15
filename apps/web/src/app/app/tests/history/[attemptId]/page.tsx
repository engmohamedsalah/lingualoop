import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireRole } from "@/lib/auth";

export default async function TestResultPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const user = await requireRole("learner");
  const { attemptId } = await params;
  const attempt = await prisma.testAttempt.findFirst({
    where: { id: attemptId, userId: user.id, assignment: { classGroupId: user.classGroupId } },
    include: {
      test: { select: { title: true } },
      testVersion: { include: { questions: { orderBy: { sortOrder: "asc" } } } },
      manualGrades: true,
    },
  });
  if (!attempt?.testVersion || attempt.status === "in_progress") notFound();
  const answers = parseAnswers(attempt.answers);
  const grades = new Map(attempt.manualGrades.map((grade) => [grade.questionId, grade]));
  return <div className="flex flex-col gap-6"><Link href="/app/tests/history" className="w-fit text-body-sm font-semibold text-primary">← Test history</Link><header><h1 className="text-headline-md">{attempt.test.title}</h1><p className="text-body-sm text-on-surface-variant">Attempt {attempt.attemptNumber} · {attempt.gradingStatus === "pending_manual" ? "Teacher review pending" : `${attempt.score}/${attempt.maxScore}`}</p></header><div className="grid gap-4">{attempt.testVersion.questions.map((question, index) => { const answer = answers.get(question.id) ?? "No answer"; const grade = grades.get(question.id); return <GlassCard key={question.id} className="p-5"><p className="text-label-caps text-on-surface-variant">Question {index + 1} · {question.skill}</p><h2 className="mt-1 font-semibold">{question.prompt}</h2><div className="mt-3 rounded-xl bg-surface-container-low p-3 text-body-sm"><strong>Your answer:</strong> <span className="whitespace-pre-wrap">{answer}</span></div>{grade ? <div className="mt-3 rounded-xl bg-tertiary/10 p-3 text-body-sm"><strong>Teacher score:</strong> {grade.points}/{question.points}<br />{grade.feedback ? <span>{grade.feedback}</span> : null}</div> : question.type !== "mcq" && question.type !== "gapFill" ? <p className="mt-3 text-body-sm text-amber-800">Teacher feedback is pending.</p> : null}</GlassCard>; })}</div></div>;
}

function parseAnswers(raw: string): Map<string, string> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Map();
    return new Map(parsed.flatMap((item): Array<[string, string]> => item && typeof item === "object" && typeof (item as Record<string, unknown>).questionId === "string" && typeof (item as Record<string, unknown>).answer === "string" ? [[(item as { questionId: string }).questionId, (item as { answer: string }).answer]] : []));
  } catch { return new Map(); }
}
