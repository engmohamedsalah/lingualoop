import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { ensureSpecialPracticeCard } from "@/features/student/practice/special-card";
import { SpeakingPractice } from "@/features/student/practice/speaking-practice";

const prompt = "Give your opinion about the best way to learn a language and support it with an example.";

export default async function SpeakingPracticePage() {
  const user = await requireRole("learner");
  const [cardId, dbUser] = await Promise.all([
    ensureSpecialPracticeCard(prisma, { userId: user.id, mode: "speaking" }),
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { recordingConsent: true, preference: { select: { recordingConsentAt: true } } } }),
  ]);
  return <SpeakingPractice cardId={cardId} prompt={prompt} consent={Boolean(dbUser.recordingConsent && dbUser.preference?.recordingConsentAt)} />;
}
