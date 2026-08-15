import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { ensureSpecialPracticeCard } from "@/features/student/practice/special-card";
import { WritingPractice } from "@/features/student/practice/writing-practice";

const prompt = "Describe a habit that helps you learn and explain why it works.";

export default async function WritingPracticePage() {
  const user = await requireRole("learner");
  const cardId = await ensureSpecialPracticeCard(prisma, { userId: user.id, mode: "writing" });
  return <WritingPractice cardId={cardId} prompt={prompt} />;
}
