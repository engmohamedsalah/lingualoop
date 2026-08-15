import type { PrismaClient } from "@lingualoop/db";
import type { Skill } from "@lingualoop/types";
import { z } from "zod";

interface PlacementQuestionInternal {
  id: string;
  skill: Skill;
  prompt: string;
  options: string[];
  answer: string;
}

export type PlacementQuestion = Omit<PlacementQuestionInternal, "answer">;

interface PlacementRecord {
  id: string;
  userId: string;
  status: string;
  questionsJson: string;
  answersJson: string;
}

interface SaveStepRecord {
  userId: string;
  onboardingStep: number;
  onboardingCompletedAt?: Date;
  nativeLanguage?: string;
  targetExam?: string | null;
  targetScore?: string | null;
  targetDate?: Date | null;
  learningMode?: string;
  vibe?: string;
  timezone?: string;
  notificationAssignments?: boolean;
  notificationReminders?: boolean;
  recordingConsent?: boolean;
  recordingConsentAt?: Date | null;
  teacherVisibility?: boolean;
}

export interface OnboardingRepository {
  saveStep(input: SaveStepRecord): Promise<void>;
  findOpenPlacement(input: { userId: string }): Promise<PlacementRecord | null>;
  createPlacement(input: {
    userId: string;
    version: number;
    questionsJson: string;
    answersJson: string;
    startedAt: Date;
  }): Promise<PlacementRecord>;
  findOwnedPlacement(input: { userId: string; attemptId: string }): Promise<PlacementRecord | null>;
  updateAnswers(input: { attemptId: string; answersJson: string }): Promise<void>;
  completePlacement(input: { attemptId: string; levelsJson: string; score: number; completedAt: Date }): Promise<void>;
}

const stepOneSchema = z.object({
  nativeLanguage: z.string().trim().min(2).max(80),
  targetExam: z.string().trim().max(80).optional(),
  targetScore: z.string().trim().max(40).optional(),
  targetDate: z.string().date().optional(),
}).strict();

const stepTwoSchema = z.object({
  learningMode: z.enum(["balanced", "intensive", "gentle"]),
  vibe: z.enum(["calm", "encouraging", "direct"]),
  timezone: z.string().trim().min(1).max(100),
  notificationAssignments: z.boolean(),
  notificationReminders: z.boolean(),
}).strict();

const stepThreeSchema = z.object({
  recordingConsent: z.boolean(),
  teacherVisibility: z.boolean(),
}).strict();

export async function saveOnboardingStep(
  repository: OnboardingRepository,
  input: { userId: string; step: number; data: unknown; now: Date },
): Promise<{ ok: true; nextStep: number | null } | { ok: false; error: string }> {
  if (input.step === 1) {
    const parsed = stepOneSchema.safeParse(input.data);
    if (!parsed.success) return { ok: false, error: "Check your language and learning target." };
    await repository.saveStep({
      userId: input.userId,
      onboardingStep: 2,
      nativeLanguage: parsed.data.nativeLanguage,
      targetExam: parsed.data.targetExam || null,
      targetScore: parsed.data.targetScore || null,
      targetDate: parsed.data.targetDate ? new Date(`${parsed.data.targetDate}T00:00:00.000Z`) : null,
    });
    return { ok: true, nextStep: 2 };
  }

  if (input.step === 2) {
    const parsed = stepTwoSchema.safeParse(input.data);
    if (!parsed.success) return { ok: false, error: "Choose valid study preferences." };
    await repository.saveStep({ userId: input.userId, onboardingStep: 3, ...parsed.data });
    return { ok: true, nextStep: 3 };
  }

  if (input.step === 3) {
    const parsed = stepThreeSchema.safeParse(input.data);
    if (!parsed.success) return { ok: false, error: "Choose your privacy preferences." };
    await repository.saveStep({
      userId: input.userId,
      onboardingStep: 3,
      onboardingCompletedAt: input.now,
      recordingConsent: parsed.data.recordingConsent,
      recordingConsentAt: parsed.data.recordingConsent ? input.now : null,
      teacherVisibility: parsed.data.teacherVisibility,
    });
    return { ok: true, nextStep: null };
  }

  return { ok: false, error: "Unknown onboarding step." };
}

const placementQuestions: PlacementQuestionInternal[] = [
  { id: "r1", skill: "Reading", prompt: "Choose the closest meaning of 'brief'.", options: ["short", "loud", "late"], answer: "short" },
  { id: "r2", skill: "Reading", prompt: "Which sentence describes a contrast?", options: ["Although it rained, we walked.", "We walked and talked.", "Walk carefully."], answer: "Although it rained, we walked." },
  { id: "l1", skill: "Listening", prompt: "In ‘Could you repeat that?’, what does the speaker need?", options: ["To hear it again", "To leave", "To pay"], answer: "To hear it again" },
  { id: "l2", skill: "Listening", prompt: "Which phrase politely asks someone to slow down?", options: ["Could you speak more slowly?", "Stop speaking.", "Say nothing."], answer: "Could you speak more slowly?" },
  { id: "w1", skill: "Writing", prompt: "Choose the grammatically complete sentence.", options: ["She works every day.", "She working every day.", "Works every day she."], answer: "She works every day." },
  { id: "w2", skill: "Writing", prompt: "Choose the best formal connector.", options: ["Therefore", "Stuff", "You know"], answer: "Therefore" },
  { id: "s1", skill: "Speaking", prompt: "Choose the clearest way to give an opinion.", options: ["In my view, the plan is useful.", "Plan useful maybe thing.", "Useful."], answer: "In my view, the plan is useful." },
  { id: "s2", skill: "Speaking", prompt: "Choose the polite clarification request.", options: ["What do you mean by that?", "Wrong.", "No talk."], answer: "What do you mean by that?" },
];

function decodeQuestions(raw: string): PlacementQuestionInternal[] | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return null;
    const parsed = z.array(z.object({
      id: z.string(),
      skill: z.enum(["Reading", "Listening", "Writing", "Speaking"]),
      prompt: z.string(),
      options: z.array(z.string()).min(2),
      answer: z.string(),
    })).safeParse(value);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function decodeAnswers(raw: string): Array<{ questionId: string; answer: string }> | null {
  try {
    const parsed = z.array(z.object({ questionId: z.string(), answer: z.string() })).safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function publicQuestions(questions: PlacementQuestionInternal[]): PlacementQuestion[] {
  return questions.map((question) => ({
    id: question.id,
    skill: question.skill,
    prompt: question.prompt,
    options: question.options,
  }));
}

export async function startPlacement(
  repository: OnboardingRepository,
  input: { userId: string; now: Date },
): Promise<{ id: string; questions: PlacementQuestion[] }> {
  const open = await repository.findOpenPlacement({ userId: input.userId });
  if (open) {
    const questions = decodeQuestions(open.questionsJson) ?? [];
    return { id: open.id, questions: publicQuestions(questions) };
  }
  const created = await repository.createPlacement({
    userId: input.userId,
    version: 1,
    questionsJson: JSON.stringify(placementQuestions),
    answersJson: "[]",
    startedAt: input.now,
  });
  return { id: created.id, questions: publicQuestions(placementQuestions) };
}

export async function submitPlacementAnswer(
  repository: OnboardingRepository,
  input: { userId: string; attemptId: string; questionId: string; answer: string },
): Promise<{ ok: true } | { ok: false; code: "not_found" | "invalid" | "duplicate" }> {
  const attempt = await repository.findOwnedPlacement({ userId: input.userId, attemptId: input.attemptId });
  if (!attempt || attempt.status !== "in_progress") return { ok: false, code: "not_found" };
  const questions = decodeQuestions(attempt.questionsJson);
  const answers = decodeAnswers(attempt.answersJson);
  if (!questions || !answers) return { ok: false, code: "invalid" };
  const question = questions.find((candidate) => candidate.id === input.questionId);
  if (!question || !question.options.includes(input.answer)) return { ok: false, code: "invalid" };
  if (answers.some((answer) => answer.questionId === input.questionId)) return { ok: false, code: "duplicate" };
  await repository.updateAnswers({ attemptId: attempt.id, answersJson: JSON.stringify([...answers, { questionId: input.questionId, answer: input.answer }]) });
  return { ok: true };
}

export async function completePlacement(
  repository: OnboardingRepository,
  input: { userId: string; attemptId: string; now: Date },
): Promise<{ ok: true; score: number; levels: Record<Skill, string> } | { ok: false; code: "not_found" | "incomplete" | "invalid" }> {
  const attempt = await repository.findOwnedPlacement({ userId: input.userId, attemptId: input.attemptId });
  if (!attempt || attempt.status !== "in_progress") return { ok: false, code: "not_found" };
  const questions = decodeQuestions(attempt.questionsJson);
  const answers = decodeAnswers(attempt.answersJson);
  if (!questions || !answers) return { ok: false, code: "invalid" };
  if (answers.length !== questions.length) return { ok: false, code: "incomplete" };
  const answerMap = new Map(answers.map((answer) => [answer.questionId, answer.answer]));
  const skills: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];
  const levels = Object.fromEntries(skills.map((skill) => {
    const skillQuestions = questions.filter((question) => question.skill === skill);
    const correct = skillQuestions.filter((question) => answerMap.get(question.id) === question.answer).length;
    return [skill, correct === skillQuestions.length ? "B1" : correct > 0 ? "A2" : "A1"];
  })) as Record<Skill, string>;
  const correct = questions.filter((question) => answerMap.get(question.id) === question.answer).length;
  const score = Math.max(0, Math.min(100, Math.round((correct / questions.length) * 100)));
  await repository.completePlacement({ attemptId: attempt.id, levelsJson: JSON.stringify(levels), score, completedAt: input.now });
  return { ok: true, score, levels };
}

export function createPrismaOnboardingRepository(prisma: PrismaClient): OnboardingRepository {
  return {
    async saveStep(input) {
      await prisma.$transaction(async (transaction) => {
        await transaction.user.update({
          where: { id: input.userId },
          data: {
            ...(input.nativeLanguage !== undefined ? { nativeLanguage: input.nativeLanguage } : {}),
            ...(input.targetExam !== undefined ? { targetExam: input.targetExam } : {}),
            ...(input.targetScore !== undefined ? { targetScore: input.targetScore } : {}),
            ...(input.targetDate !== undefined ? { targetDate: input.targetDate } : {}),
            ...(input.recordingConsent !== undefined ? { recordingConsent: input.recordingConsent } : {}),
            ...(input.teacherVisibility !== undefined ? { teacherVisibility: input.teacherVisibility } : {}),
          },
        });
        await transaction.userPreference.upsert({
          where: { userId: input.userId },
          create: {
            userId: input.userId,
            onboardingStep: input.onboardingStep,
            onboardingCompletedAt: input.onboardingCompletedAt,
            learningMode: input.learningMode,
            vibe: input.vibe,
            timezone: input.timezone,
            notificationAssignments: input.notificationAssignments,
            notificationReminders: input.notificationReminders,
            recordingConsentAt: input.recordingConsentAt,
          },
          update: {
            onboardingStep: input.onboardingStep,
            ...(input.onboardingCompletedAt !== undefined ? { onboardingCompletedAt: input.onboardingCompletedAt } : {}),
            ...(input.learningMode !== undefined ? { learningMode: input.learningMode } : {}),
            ...(input.vibe !== undefined ? { vibe: input.vibe } : {}),
            ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
            ...(input.notificationAssignments !== undefined ? { notificationAssignments: input.notificationAssignments } : {}),
            ...(input.notificationReminders !== undefined ? { notificationReminders: input.notificationReminders } : {}),
            ...(input.recordingConsentAt !== undefined ? { recordingConsentAt: input.recordingConsentAt } : {}),
          },
        });
      });
    },
    findOpenPlacement(input) {
      return prisma.placementAttempt.findFirst({ where: { userId: input.userId, status: "in_progress" }, orderBy: { startedAt: "desc" } });
    },
    createPlacement(input) {
      return prisma.placementAttempt.create({ data: input });
    },
    findOwnedPlacement(input) {
      return prisma.placementAttempt.findFirst({ where: { id: input.attemptId, userId: input.userId } });
    },
    async updateAnswers(input) {
      await prisma.placementAttempt.update({ where: { id: input.attemptId }, data: { answersJson: input.answersJson } });
    },
    async completePlacement(input) {
      await prisma.placementAttempt.update({
        where: { id: input.attemptId },
        data: { status: "completed", levelsJson: input.levelsJson, score: input.score, completedAt: input.completedAt },
      });
    },
  };
}
