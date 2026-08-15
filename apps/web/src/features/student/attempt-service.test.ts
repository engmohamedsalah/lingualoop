import { describe, expect, it } from "vitest";
import { Prisma, type PrismaClient } from "@lingualoop/db";
import type { AccessibleAssignment } from "./assessment-policy";
import { startOrResumeAttempt, submitAttempt } from "./attempt-service";

const now = new Date("2026-08-14T12:00:00.000Z");

function accessibleAssignment(overrides: Partial<AccessibleAssignment> = {}): AccessibleAssignment {
  return {
    id: "assignment-1",
    idempotencyKey: null,
    testId: "test-1",
    testVersionId: "test-version-1",
    lessonId: null,
    classGroupId: "class-1",
    learnerId: null,
    dueDate: null,
    availableAt: null,
    attemptsAllowed: 2,
    status: "assigned",
    assignedAt: new Date("2026-08-10T00:00:00.000Z"),
    test: {
      id: "test-1",
      orgId: "org-1",
      authorId: "teacher-1",
      title: "Assessment",
      instructions: "",
      cefrLevel: "B1",
      timeLimitMin: 10,
      shuffle: false,
      status: "published",
      createdAt: new Date("2026-08-10T00:00:00.000Z"),
      updatedAt: new Date("2026-08-10T00:00:00.000Z"),
      questions: [],
    },
    ...overrides,
    deliveries: overrides.deliveries ?? [],
  };
}

function question(overrides: Partial<AccessibleAssignment["test"]["questions"][number]> = {}) {
  return {
    id: "question-1",
    testId: "test-1",
    type: "mcq",
    prompt: "Choose the payment method",
    passage: "",
    skill: "Reading",
    cefrLevel: "B1",
    points: 2,
    sortOrder: 0,
    options: JSON.stringify(["cash", "card"]),
    answer: "card",
    ...overrides,
  };
}

function assignmentWithQuestions(overrides: Partial<AccessibleAssignment> = {}): AccessibleAssignment {
  const base = accessibleAssignment();
  return {
    ...base,
    ...overrides,
    test: overrides.test ?? {
      ...base.test,
      questions: [
        question(),
        question({
          id: "question-2",
          type: "gapFill",
          prompt: "Complete the sentence",
          skill: "Listening",
          points: 1,
          sortOrder: 1,
          options: "[]",
          answer: "digital",
        }),
        question({
          id: "question-3",
          type: "writing",
          prompt: "Explain your preference",
          skill: "Writing",
          points: 5,
          sortOrder: 2,
          options: "[]",
          answer: "Use the rubric",
        }),
      ],
    },
  };
}

interface AttemptRow {
  id: string;
  assignmentId: string | null;
  testId: string;
  testVersionId: string | null;
  userId: string;
  attemptNumber: number;
  answers: string;
  manualCount: number;
  gradingStatus: string;
  score: number;
  maxScore: number;
  perSkill: string;
  status: string;
  startedAt: Date;
  expiresAt: Date | null;
  completedAt: Date | null;
}

function attempt(overrides: Partial<AttemptRow> = {}): AttemptRow {
  return {
    id: "attempt-1",
    assignmentId: "assignment-1",
    testId: "test-1",
    testVersionId: "test-version-1",
    userId: "user-1",
    attemptNumber: 1,
    answers: "[]",
    manualCount: 0,
    gradingStatus: "not_graded",
    score: 0,
    maxScore: 0,
    perSkill: "{}",
    status: "in_progress",
    startedAt: new Date("2026-08-14T11:55:00.000Z"),
    expiresAt: new Date("2026-08-14T12:05:00.000Z"),
    completedAt: null,
    ...overrides,
  };
}

function createDatabase(options: {
  assignment?: AccessibleAssignment | null;
  attempts?: AttemptRow[];
  conflictOnCreate?: boolean;
  conflictWinnerExpiresAt?: Date;
  casMissOnSubmit?: boolean;
  casMissPersisted?: Partial<AttemptRow>;
  testVersionStatus?: string;
} = {}) {
  const assignment = options.assignment === undefined ? accessibleAssignment() : options.assignment;
  const attempts = [...(options.attempts ?? [])];
  const progressSnapshots: Array<{ userId: string; skill: string; level: string }> = [];
  const learningEvents: Array<{ userId: string; kind: string; sourceType: string; sourceId: string; occurredAt: Date }> = [];
  let nextId = attempts.length + 1;
  let hasConflicted = false;

  const db = {
    testAssignment: {
      findMany: async () => (assignment ? [assignment] : []),
    },
    testAttempt: {
      findFirst: async (raw: unknown) => {
        const args = raw as { where: { id?: string; userId?: string; assignmentId?: string; status?: string } };
        const row = args.where.id
          ? attempts.find((item) => item.id === args.where.id && item.userId === args.where.userId)
          : attempts
              .filter(
                (item) =>
                  item.assignmentId === args.where.assignmentId &&
                  item.userId === args.where.userId &&
                  item.status === args.where.status,
              )
              .sort((left, right) => right.attemptNumber - left.attemptNumber)[0];
        return row
          ? {
              ...row,
              assignment,
              testVersion: row.testVersionId && assignment
                ? { ...assignment.test, id: row.testVersionId, status: options.testVersionStatus ?? assignment.test.status, questions: assignment.test.questions }
                : null,
            }
          : null;
      },
      updateMany: async (raw: unknown) => {
        const args = raw as {
          where: { id?: string; userId?: string; status?: string };
          data: Partial<AttemptRow>;
        };
        if (args.where.id) {
          const row = attempts.find(
            (item) => item.id === args.where.id && item.userId === args.where.userId && item.status === args.where.status,
          );
          if (options.casMissOnSubmit) {
            if (row) Object.assign(row, options.casMissPersisted);
            return { count: 0 };
          }
          if (!row) return { count: 0 };
          Object.assign(row, args.data);
          return { count: 1 };
        }

        let count = 0;
        for (const row of attempts) {
          if (row.assignmentId === assignment?.id && row.userId === "user-1" && row.status === "in_progress" && row.expiresAt && row.expiresAt <= now) {
            Object.assign(row, args.data);
            count += 1;
          }
        }
        return { count };
      },
      count: async () => attempts.filter((row) => row.assignmentId === assignment?.id && row.userId === "user-1").length,
      create: async (raw: unknown) => {
        const args = raw as { data: Omit<AttemptRow, "id" | "answers" | "manualCount" | "gradingStatus" | "score" | "maxScore" | "perSkill" | "status" | "completedAt"> };
        const created = attempt({
          id: `attempt-${nextId++}`,
          ...args.data,
          expiresAt: options.conflictWinnerExpiresAt ?? args.data.expiresAt,
        });
        attempts.push(created);
        if (options.conflictOnCreate && !hasConflicted) {
          hasConflicted = true;
          throw new Prisma.PrismaClientKnownRequestError("duplicate attempt number", {
            code: "P2002",
            clientVersion: "6.19.3",
          });
        }
        return created;
      },
    },
    progressSnapshot: {
      create: async (raw: unknown) => {
        const args = raw as { data: { userId: string; skill: string; level: string } };
        progressSnapshots.push(args.data);
        return { id: `progress-${progressSnapshots.length}`, capturedAt: now, ...args.data };
      },
    },
    learningEvent: {
      create: async (raw: unknown) => {
        const args = raw as { data: { userId: string; kind: string; sourceType: string; sourceId: string; occurredAt: Date } };
        learningEvents.push(args.data);
        return { id: `event-${learningEvents.length}`, ...args.data };
      },
    },
  };
  Object.assign(db, { $transaction: async <T>(operation: (tx: typeof db) => Promise<T>) => operation(db) });

  return { db: db as unknown as PrismaClient, attempts, progressSnapshots, learningEvents };
}

const input = {
  userId: "user-1",
  classGroupId: "class-1",
  testId: "test-1",
  now,
};

describe("startOrResumeAttempt", () => {
  it("starts an accessible timed attempt", async () => {
    const { db, attempts } = createDatabase();

    await expect(startOrResumeAttempt(db, input)).resolves.toEqual({
      ok: true,
      attemptId: "attempt-1",
      attemptNumber: 1,
      expiresAt: "2026-08-14T12:10:00.000Z",
      attemptsRemaining: 1,
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]?.startedAt).toEqual(now);
    expect(attempts[0]?.testVersionId).toBe("test-version-1");
  });

  it("resumes an unexpired in-progress attempt", async () => {
    const existing = attempt();
    const { db, attempts } = createDatabase({ attempts: [existing] });

    const result = await startOrResumeAttempt(db, input);

    expect(result).toMatchObject({ ok: true, attemptId: existing.id, attemptNumber: 1, attemptsRemaining: 1 });
    expect(attempts).toHaveLength(1);
  });

  it("expires a stale attempt before starting the next number", async () => {
    const stale = attempt({ expiresAt: new Date("2026-08-14T11:59:00.000Z") });
    const { db, attempts } = createDatabase({ attempts: [stale] });

    await expect(startOrResumeAttempt(db, input)).resolves.toMatchObject({
      ok: true,
      attemptNumber: 2,
      attemptsRemaining: 0,
    });
    expect(attempts[0]?.status).toBe("expired");
    expect(attempts[0]?.completedAt).toEqual(now);
  });

  it("rejects when the per-assignment attempt pool is exhausted", async () => {
    const completed = attempt({ status: "completed", completedAt: now });
    const { db } = createDatabase({ assignment: accessibleAssignment({ attemptsAllowed: 1 }), attempts: [completed] });

    await expect(startOrResumeAttempt(db, input)).resolves.toMatchObject({
      ok: false,
      code: "attempts_exhausted",
    });
  });

  it("returns unavailable when no accessible assignment exists", async () => {
    const { db } = createDatabase({ assignment: null });

    await expect(startOrResumeAttempt(db, input)).resolves.toMatchObject({ ok: false, code: "unavailable" });
  });

  it("returns the winning attempt after a P2002 create race", async () => {
    const { db, attempts } = createDatabase({ conflictOnCreate: true });

    await expect(startOrResumeAttempt(db, input)).resolves.toMatchObject({
      ok: true,
      attemptId: "attempt-1",
      attemptNumber: 1,
    });
    expect(attempts).toHaveLength(1);
  });

  it("expires a stale P2002 race winner before continuing the attempt pool", async () => {
    const { db, attempts } = createDatabase({
      conflictOnCreate: true,
      conflictWinnerExpiresAt: new Date("2026-08-14T11:59:00.000Z"),
    });

    await expect(startOrResumeAttempt(db, input)).resolves.toMatchObject({
      ok: true,
      attemptNumber: 2,
      attemptsRemaining: 0,
    });
    expect(attempts[0]).toMatchObject({ status: "expired", completedAt: now });
  });

  it("starts a fresh attempt pool for a recreated assignment", async () => {
    const historical = attempt({ assignmentId: "assignment-1", status: "completed", completedAt: now });
    const recreated = accessibleAssignment({ id: "assignment-2" });
    const { db } = createDatabase({ assignment: recreated, attempts: [historical] });

    await expect(startOrResumeAttempt(db, input)).resolves.toMatchObject({
      ok: true,
      attemptNumber: 1,
      attemptsRemaining: 1,
    });
  });
});

const submittedAnswers = [
  { questionId: "question-1", answer: "1" },
  { questionId: "question-2", answer: "digital" },
  { questionId: "question-3", answer: "I prefer cards because they are convenient." },
];

describe("submitAttempt", () => {
  it("accepts unanswered objective questions as incorrect and persists the snapshot", async () => {
    const assignment = assignmentWithQuestions();
    const current = attempt();
    const unanswered = [
      { questionId: "question-1", answer: "" },
      { questionId: "question-2", answer: "" },
      { questionId: "question-3", answer: "" },
    ];
    const { db, attempts } = createDatabase({ assignment, attempts: [current] });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: unanswered, now }),
    ).resolves.toMatchObject({ ok: true, status: "completed", score: 0, maxScore: 3, manualCount: 0 });
    expect(attempts[0]).toMatchObject({ answers: JSON.stringify(unanswered), status: "completed" });
  });

  it("persists unanswered objective questions when the attempt has expired", async () => {
    const assignment = assignmentWithQuestions();
    const current = attempt({ expiresAt: new Date("2026-08-14T11:59:00.000Z") });
    const unanswered = assignment.test.questions.map((item) => ({ questionId: item.id, answer: "" }));
    const { db, attempts, progressSnapshots } = createDatabase({ assignment, attempts: [current] });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: unanswered, now }),
    ).resolves.toEqual({ ok: true, status: "expired", manualCount: 0 });
    expect(attempts[0]).toMatchObject({ answers: JSON.stringify(unanswered), status: "expired" });
    expect(progressSnapshots).toEqual([]);
  });

  it("rejects invalid MCQ indexes without accepting an out-of-range answer", async () => {
    const assignment = assignmentWithQuestions();
    const current = attempt();
    const { db } = createDatabase({ assignment, attempts: [current] });

    await expect(
      submitAttempt(db, {
        userId: "user-1",
        attemptId: current.id,
        answers: [{ questionId: "question-1", answer: "999" }],
        now,
      }),
    ).resolves.toMatchObject({ ok: false, code: "invalid" });
  });

  it("rejects duplicate answers for the same question", async () => {
    const assignment = assignmentWithQuestions();
    const current = attempt();
    const { db } = createDatabase({ assignment, attempts: [current] });

    await expect(
      submitAttempt(db, {
        userId: "user-1",
        attemptId: current.id,
        answers: [
          { questionId: "question-1", answer: "0" },
          { questionId: "question-1", answer: "1" },
        ],
        now,
      }),
    ).resolves.toMatchObject({ ok: false, code: "invalid" });
  });

  it("does not submit another learner's attempt", async () => {
    const current = attempt({ userId: "other-user" });
    const { db } = createDatabase({ assignment: assignmentWithQuestions(), attempts: [current] });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: submittedAnswers, now }),
    ).resolves.toMatchObject({ ok: false, code: "unavailable" });
  });

  it("does not submit an attempt after its assignment is withdrawn", async () => {
    const current = attempt();
    const assignment = assignmentWithQuestions({ status: "withdrawn" });
    const { db } = createDatabase({ assignment, attempts: [current] });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: submittedAnswers, now }),
    ).resolves.toMatchObject({ ok: false, code: "unavailable" });
  });

  it("grades against an assigned published version even after the author archives the root", async () => {
    const base = assignmentWithQuestions();
    const assignment = assignmentWithQuestions({ test: { ...base.test, status: "archived" } });
    const current = attempt();
    const { db } = createDatabase({ assignment, attempts: [current], testVersionStatus: "published" });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: submittedAnswers, now }),
    ).resolves.toMatchObject({ ok: true, status: "completed" });
  });

  it("rejects hostile skill keys without mutating object prototypes", async () => {
    const base = accessibleAssignment();
    const assignment = assignmentWithQuestions({
      test: { ...base.test, questions: [question({ skill: "__proto__" })] },
    });
    const current = attempt();
    const { db } = createDatabase({ assignment, attempts: [current] });

    try {
      await expect(
        submitAttempt(db, {
          userId: "user-1",
          attemptId: current.id,
          answers: [{ questionId: "question-1", answer: "1" }],
          now,
        }),
      ).resolves.toMatchObject({ ok: false, code: "invalid" });
      expect(Object.prototype).not.toHaveProperty("total");
      expect(Object.prototype).not.toHaveProperty("correct");
    } finally {
      delete (Object.prototype as { total?: unknown }).total;
      delete (Object.prototype as { correct?: unknown }).correct;
    }
  });

  it("persists objective results and manual responses", async () => {
    const assignment = assignmentWithQuestions();
    const current = attempt();
    const { db, attempts, progressSnapshots, learningEvents } = createDatabase({ assignment, attempts: [current] });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: submittedAnswers, now }),
    ).resolves.toEqual({
      ok: true,
      status: "completed",
      score: 3,
      maxScore: 3,
      manualCount: 1,
      perSkill: {
        Reading: { correct: 2, total: 2 },
        Listening: { correct: 1, total: 1 },
      },
    });
    expect(attempts[0]).toMatchObject({
      answers: JSON.stringify(submittedAnswers),
      manualCount: 1,
      gradingStatus: "pending_manual",
      status: "completed",
      score: 3,
      maxScore: 3,
    });
    expect(progressSnapshots).toEqual([
      { userId: "user-1", skill: "Reading", level: "B2" },
      { userId: "user-1", skill: "Listening", level: "B2" },
    ]);
    expect(learningEvents).toEqual([
      { userId: "user-1", kind: "test_completed", sourceType: "test_attempt", sourceId: current.id, occurredAt: now },
    ]);
  });

  it("persists late answers as expired without score or progress", async () => {
    const assignment = assignmentWithQuestions();
    const current = attempt({ expiresAt: new Date("2026-08-14T11:59:00.000Z") });
    const { db, attempts, progressSnapshots } = createDatabase({ assignment, attempts: [current] });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: submittedAnswers, now }),
    ).resolves.toEqual({ ok: true, status: "expired", manualCount: 1 });
    expect(attempts[0]).toMatchObject({
      answers: JSON.stringify(submittedAnswers),
      manualCount: 1,
      gradingStatus: "not_graded",
      status: "expired",
      score: 0,
      maxScore: 0,
    });
    expect(progressSnapshots).toEqual([]);
  });

  it("allows a bound unexpired attempt after the assignment due date", async () => {
    const assignment = assignmentWithQuestions({ dueDate: new Date("2026-08-13T00:00:00.000Z") });
    const current = attempt({ expiresAt: new Date("2026-08-14T12:05:00.000Z") });
    const { db } = createDatabase({ assignment, attempts: [current] });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: submittedAnswers, now }),
    ).resolves.toMatchObject({ ok: true, status: "completed", score: 3 });
  });

  it("returns an already completed result without creating progress again", async () => {
    const perSkill = { Reading: { correct: 2, total: 2 } };
    const completed = attempt({
      status: "completed",
      completedAt: now,
      score: 2,
      maxScore: 2,
      manualCount: 0,
      gradingStatus: "graded",
      perSkill: JSON.stringify(perSkill),
    });
    const { db, progressSnapshots } = createDatabase({ assignment: assignmentWithQuestions(), attempts: [completed] });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: completed.id, answers: submittedAnswers, now }),
    ).resolves.toEqual({
      ok: true,
      status: "completed",
      score: 2,
      maxScore: 2,
      manualCount: 0,
      perSkill,
    });
    expect(progressSnapshots).toEqual([]);
  });

  it("re-reads the persisted winner after a compare-and-set miss", async () => {
    const perSkill = { Reading: { correct: 2, total: 2 } };
    const current = attempt();
    const { db, progressSnapshots } = createDatabase({
      assignment: assignmentWithQuestions(),
      attempts: [current],
      casMissOnSubmit: true,
      casMissPersisted: {
        status: "completed",
        completedAt: now,
        score: 2,
        maxScore: 2,
        manualCount: 0,
        gradingStatus: "graded",
        perSkill: JSON.stringify(perSkill),
      },
    });

    await expect(
      submitAttempt(db, { userId: "user-1", attemptId: current.id, answers: submittedAnswers, now }),
    ).resolves.toMatchObject({ ok: true, status: "completed", score: 2, maxScore: 2 });
    expect(progressSnapshots).toEqual([]);
  });

  it("creates one progress snapshot per scored skill across repeated submissions", async () => {
    const current = attempt();
    const { db, progressSnapshots } = createDatabase({ assignment: assignmentWithQuestions(), attempts: [current] });
    const submission = { userId: "user-1", attemptId: current.id, answers: submittedAnswers, now };

    await submitAttempt(db, submission);
    await submitAttempt(db, submission);

    expect(progressSnapshots).toHaveLength(2);
  });
});
