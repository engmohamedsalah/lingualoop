import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import type { QuestionType, Skill } from "@lingualoop/types";
import { decodeQuestionOptions } from "@/features/content/decoders";
import { TestBuilder, type QuestionDraft } from "@/features/teacher/test-builder";
import { requireTeachingContext } from "@/lib/auth";

const questionTypes: QuestionType[] = ["mcq", "gapFill", "reading", "writing", "listening"];
const skills: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

export default async function EditTestPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireTeachingContext();
  const { id } = await params;
  const test = await prisma.test.findFirst({
    where: { id, authorId: actor.id, orgId: actor.orgId, status: { not: "archived" } },
    include: {
      questions: { orderBy: { sortOrder: "asc" } },
      versions: {
        where: { status: "draft" },
        orderBy: { versionNumber: "desc" },
        take: 1,
        include: { questions: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });
  if (!test) notFound();

  const draft = test.versions[0];
  const content = draft ?? test;
  const questions = content.questions.flatMap<QuestionDraft>((question) => {
    if (!questionTypes.includes(question.type as QuestionType) || !skills.includes(question.skill as Skill)) return [];
    const decoded = decodeQuestionOptions(question.options);
    const options = decoded.ok ? decoded.value : [];
    return [{
      id: question.id,
      type: question.type as QuestionType,
      prompt: question.prompt,
      passage: question.passage,
      skill: question.skill as Skill,
      cefrLevel: question.cefrLevel,
      points: question.points,
      options: question.type === "mcq" ? [...options, "", "", "", ""].slice(0, Math.max(4, options.length)) : options,
      answer: question.type === "mcq" ? String(options.indexOf(question.answer)).replace("-1", "") : question.answer,
    }];
  });

  return (
    <TestBuilder
      initial={{
        id: test.id,
        title: content.title,
        instructions: content.instructions,
        cefrLevel: content.cefrLevel,
        timeLimitMin: content.timeLimitMin ?? 10,
        shuffle: content.shuffle,
        status: draft?.status ?? test.status,
        hasPublishedVersion: test.status === "published",
        questions,
      }}
    />
  );
}
