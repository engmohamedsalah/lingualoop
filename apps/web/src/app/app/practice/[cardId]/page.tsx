import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { PracticePlayer } from "@/features/student/practice/player";
import { createPrismaPracticeRepository, getPracticePrompt } from "@/features/student/practice/service";

export default async function PracticePage({ params }: { params: Promise<{ cardId: string }> }) {
  const user = await requireRole("learner");
  const { cardId } = await params;
  const prompt = await getPracticePrompt(createPrismaPracticeRepository(prisma), { userId: user.id, cardId });
  if (!prompt) notFound();
  return <PracticePlayer prompt={prompt} />;
}
