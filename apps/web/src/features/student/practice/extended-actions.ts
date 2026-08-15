"use server";

import path from "node:path";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gradeWriting } from "@lingualoop/ai";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { aiDeps } from "@/lib/ai-deps";
import { LocalMediaStorage } from "@/lib/media/local-storage";
import { createPrismaSpeakingRepository, submitSpeaking } from "./speaking-service";
import { createPrismaWritingRepository, submitWriting } from "./writing-service";

const commonSchema = z.object({
  attemptId: z.string().regex(/^[a-zA-Z0-9_-]{8,100}$/),
  cardId: z.string().min(1).max(200),
  prompt: z.string().trim().min(5).max(1_000),
});

const writingSchema = commonSchema.extend({ response: z.string().trim().min(20).max(10_000) });

export async function submitWritingAction(input: unknown) {
  const user = await requireRole("learner");
  const parsed = writingSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Write at least 20 characters before requesting feedback." };
  const result = await submitWriting(createPrismaWritingRepository(prisma), {
    grade: (prompt, response) => gradeWriting(aiDeps, prompt, response),
  }, { ...parsed.data, userId: user.id, now: new Date() });
  if (!result.ok) return { ok: false as const, error: result.code === "not_found" ? "This practice prompt is unavailable." : "This response could not be saved." };
  revalidatePath("/app/progress");
  return { ok: true as const, result };
}

const speakingSchema = commonSchema.extend({ transcript: z.string().trim().min(20).max(10_000) });

export async function submitSpeakingAction(formData: FormData) {
  const user = await requireRole("learner");
  const parsed = speakingSchema.safeParse({
    attemptId: formData.get("attemptId"),
    cardId: formData.get("cardId"),
    prompt: formData.get("prompt"),
    transcript: formData.get("transcript"),
  });
  if (!parsed.success) return { ok: false as const, error: "Add an editable transcript of at least 20 characters." };
  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { recordingConsent: true, preference: { select: { recordingConsentAt: true } } } });
  const consent = Boolean(dbUser?.recordingConsent && dbUser.preference?.recordingConsentAt);
  if (!consent) return { ok: false as const, error: "Enable speaking-recording consent in Account before submitting." };

  const existing = await prisma.practiceAttempt.findFirst({ where: { id: parsed.data.attemptId, userId: user.id }, select: { id: true } });
  const file = formData.get("audio");
  const storage = new LocalMediaStorage(process.env.MEDIA_ROOT ?? path.join(process.cwd(), ".data", "media"));
  let media: { id: string; storageKey: string } | null = null;
  if (!existing && file instanceof File && file.size > 0) {
    try {
      const stored = await storage.put({ ownerId: user.id, bytes: new Uint8Array(await file.arrayBuffer()), mimeType: file.type, purpose: "speaking_attempt" });
      await prisma.mediaAsset.create({ data: { id: stored.id, userId: user.id, purpose: "speaking_attempt", storageKey: stored.storageKey, mimeType: stored.mimeType, byteLength: stored.byteLength, checksum: stored.checksum } });
      media = { id: stored.id, storageKey: stored.storageKey };
    } catch {
      return { ok: false as const, error: "The audio file is unsupported or larger than 8 MB. Your transcript was not submitted." };
    }
  }

  try {
    const result = await submitSpeaking(createPrismaSpeakingRepository(prisma), {
      ...parsed.data,
      userId: user.id,
      consent,
      mediaId: media?.id ?? null,
      now: new Date(),
    });
    if (!result.ok) throw new Error(result.code);
    revalidatePath("/app/progress");
    return { ok: true as const, result };
  } catch {
    if (media) {
      await prisma.mediaAsset.deleteMany({ where: { id: media.id, userId: user.id } });
      await storage.delete({ ownerId: user.id, storageKey: media.storageKey });
    }
    return { ok: false as const, error: "This speaking attempt could not be saved. Your transcript is still in the form." };
  }
}
