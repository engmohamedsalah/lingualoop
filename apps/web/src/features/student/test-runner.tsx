"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, GlassCard } from "@lingualoop/ui";
import { SKILL_COLORS } from "@lingualoop/types";
import type { LearnerQuestionDto } from "@lingualoop/types";
import {
  startTestAttemptAction,
  submitTestAction,
  type SubmitTestResult,
} from "@/features/student/actions";
import { ConfirmationDialog } from "@/components/confirmation-dialog";
import { Icon } from "@/components/icon";

interface RunnerProps {
  test: {
    id: string;
    title: string;
    instructions: string;
    timeLimitMin: number | null;
  };
  questions: LearnerQuestionDto[];
}

type AttemptState =
  | { status: "starting" }
  | {
      status: "ready";
      attemptId: string;
      expiresAt: string | null;
      attemptsRemaining: number;
    }
  | { status: "error"; error: string };

export function TestRunner({ test, questions }: RunnerProps) {
  const router = useRouter();
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const answersRef = useRef<Record<string, string>>({});
  const submittedRef = useRef(false);
  const [attempt, setAttempt] = useState<AttemptState>({ status: "starting" });
  const [startVersion, setStartVersion] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [result, setResult] = useState<SubmitTestResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  useEffect(() => {
    if (questions.length === 0) return;

    let cancelled = false;
    setAttempt({ status: "starting" });
    setSecondsRemaining(null);
    submittedRef.current = false;

    void startTestAttemptAction(test.id)
      .then((startResult) => {
        if (cancelled) return;
        if (!startResult.ok) {
          setAttempt({ status: "error", error: startResult.error });
          return;
        }

        setAttempt({
          status: "ready",
          attemptId: startResult.attemptId,
          expiresAt: startResult.expiresAt,
          attemptsRemaining: startResult.attemptsRemaining,
        });
      })
      .catch(() => {
        if (!cancelled) setAttempt({ status: "error", error: "We couldn't start this attempt. Try again." });
      });

    return () => {
      cancelled = true;
    };
  }, [questions.length, startVersion, test.id]);

  useEffect(() => {
    if (attempt.status !== "ready" || !attempt.expiresAt) {
      setSecondsRemaining(null);
      return;
    }

    const expiresAt = attempt.expiresAt;
    const updateCountdown = () => {
      setSecondsRemaining(secondsUntil(expiresAt));
    };
    updateCountdown();
    const intervalId = window.setInterval(updateCountdown, 1_000);
    return () => window.clearInterval(intervalId);
  }, [attempt]);

  const performSubmit = useCallback(
    async () => {
      if (attempt.status !== "ready" || submittedRef.current) return;

      const currentAnswers = answersRef.current;
      submittedRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      try {
        const submitResult = await submitTestAction(
          formDataWithAnswers(attempt.attemptId, questions, currentAnswers),
        );
        if (submitResult.ok) {
          setResult(submitResult);
        } else {
          submittedRef.current = false;
          setSubmitError(submitResult.error);
        }
      } catch {
        submittedRef.current = false;
        setSubmitError("We couldn't submit your answers. Try again.");
      } finally {
        setSubmitting(false);
      }
    },
    [attempt, questions],
  );

  useEffect(() => {
    if (attempt.status === "ready" && attempt.expiresAt && secondsRemaining === 0) {
      void performSubmit();
    }
  }, [attempt, performSubmit, secondsRemaining]);

  const q = questions[idx];
  if (!q) return <GlassCard className="p-10 text-center">This test has no questions yet.</GlassCard>;

  function setAnswer(questionId: string, answer: string) {
    const nextAnswers = { ...answersRef.current, [questionId]: answer };
    answersRef.current = nextAnswers;
    setAnswers(nextAnswers);
  }

  if (result?.ok && result.status === "expired") {
    return (
      <GlassCard className="mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-secondary/10">
          <Icon name="timerOff" className="h-8 w-8 text-secondary" />
        </div>
        <h1 className="text-headline-md">Time expired</h1>
        <p className="mt-2 text-body-md text-on-surface-variant">
          Your answers were saved, but this attempt is not included in your progress score.
        </p>
        {result.manualCount > 0 && (
          <p className="mt-3 text-body-sm text-on-surface-variant">
            {result.manualCount} open answer{result.manualCount === 1 ? "" : "s"} were saved.
          </p>
        )}
        <Button className="mt-6" onClick={() => router.push("/app")}>Back home</Button>
      </GlassCard>
    );
  }

  if (result?.ok && result.status === "completed") {
    return (
      <GlassCard className="mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-tertiary/10">
          <Icon name="verified" className="h-8 w-8 text-tertiary" />
        </div>
        <h1 className="text-headline-md">Test complete!</h1>
        <p className="mt-1 text-body-md text-on-surface-variant">
          You scored <strong>{result.score}/{result.maxScore}</strong>.
        </p>
        <div className="mt-6 grid gap-3 text-left">
          {Object.entries(result.perSkill).map(([skill, value]) => (
            <div key={skill} className="flex items-center justify-between rounded-xl bg-surface-container-low px-4 py-3">
              <span className="text-body-sm font-semibold">{skill}</span>
              <span className="text-body-sm">
                {value.correct}/{value.total} correct
              </span>
            </div>
          ))}
        </div>
        {result.manualCount > 0 && (
          <p className="mt-3 text-body-sm text-on-surface-variant">
            {result.manualCount} open question{result.manualCount === 1 ? "" : "s"} will be reviewed by your teacher.
          </p>
        )}
        <p className="mt-4 text-body-sm text-on-surface-variant">Results are an estimate — your teacher can see your results.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={() => router.push("/app/progress")}>See my progress</Button>
          <Button variant="soft" onClick={() => router.push("/app")}>Back home</Button>
        </div>
      </GlassCard>
    );
  }

  const options = q.type === "mcq" ? q.options : [];
  const ready = attempt.status === "ready";
  const interactionDisabled = !ready || submitting;
  const answeredCount = Object.values(answers).filter((value) => value.trim() !== "").length;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header className="rounded-2xl border border-white/40 bg-white/70 p-6 shadow-glass backdrop-blur-md">
        <h1 className="text-headline-md">{test.title}</h1>
        <p className="text-body-sm text-on-surface-variant">{test.instructions}</p>
        <div className="flex items-center gap-4 text-body-sm text-on-surface-variant">
          <span className="inline-flex items-center gap-1">
            <Icon name="quiz" className="h-4 w-4" />
            {questions.length} questions
          </span>
          {ready && attempt.expiresAt && secondsRemaining !== null && (
            <span className="inline-flex items-center gap-1 font-semibold" aria-label="Time remaining">
              <Icon name="timer" className="h-4 w-4" />
              {formatCountdown(secondsRemaining)}
            </span>
          )}
          {ready && (
            <span className="inline-flex items-center gap-1">
              <Icon name="replay" className="h-4 w-4" />
              {attempt.attemptsRemaining} attempt{attempt.attemptsRemaining === 1 ? "" : "s"} remaining
            </span>
          )}
          <span className="ml-auto">
            Question {idx + 1} of {questions.length}
          </span>
        </div>
        {attempt.status === "starting" && (
          <p className="mt-3 text-body-sm text-on-surface-variant" role="status">Starting your attempt…</p>
        )}
        {attempt.status === "error" && (
          <div className="mt-3 flex items-center gap-3 text-body-sm text-error" role="alert">
            <span>{attempt.error}</span>
            <Button variant="ghost" className="!px-2 !py-1" onClick={() => setStartVersion((version) => version + 1)}>
              Try again
            </Button>
          </div>
        )}
      </header>

      <GlassCard className="p-8">
        <div className="mb-4 flex items-center justify-between">
          <span
            className="rounded-full px-3 py-1 text-label-caps font-semibold uppercase"
            style={{ background: `${SKILL_COLORS[q.skill]}1a`, color: SKILL_COLORS[q.skill] }}
          >
            {q.skill}
          </span>
          <span className="text-label-caps text-on-surface-variant">{q.points} pt</span>
        </div>
        <p className="mb-5 text-title-sm">{q.prompt}</p>

        {q.type === "mcq" ? (
          <div className="flex flex-col gap-3">
            {options.map((option, optionIndex) => {
              const selected = answers[q.id] === String(optionIndex);
              return (
                <label
                  key={optionIndex}
                  className={`flex items-center gap-4 rounded-xl border-2 p-4 transition-colors ${
                    interactionDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                  } ${selected ? "border-primary bg-primary/5" : "border-outline-variant hover:border-primary/50"}`}
                >
                  <input
                    type="radio"
                    name={`q-${q.id}`}
                    value={String(optionIndex)}
                    checked={selected}
                    disabled={interactionDisabled}
                    onChange={() => setAnswer(q.id, String(optionIndex))}
                    className="sr-only"
                  />
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-label-caps font-bold ${
                      selected ? "border-primary bg-primary text-on-primary" : "border-outline-variant text-on-surface-variant"
                    }`}
                  >
                    {String.fromCharCode(65 + optionIndex)}
                  </span>
                  <span className="text-body-md">{option}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-label-caps font-semibold text-on-surface-variant">YOUR ANSWER</label>
            <input
              type="text"
              value={answers[q.id] ?? ""}
              disabled={interactionDisabled}
              onChange={(event) => setAnswer(q.id, event.target.value)}
              placeholder="Type your answer…"
              className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest/60 px-4 py-3 focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        )}
      </GlassCard>

      <div className="flex items-center justify-between">
        <Button variant="ghost" disabled={idx === 0 || interactionDisabled} onClick={() => setIdx((current) => current - 1)}>
          ← Previous
        </Button>
        <span className="text-body-sm text-on-surface-variant" aria-live="polite">
          {answeredCount} of {questions.length} answered
        </span>
        {idx < questions.length - 1 ? (
          <Button disabled={interactionDisabled} onClick={() => setIdx((current) => current + 1)}>Next →</Button>
        ) : (
          <Button onClick={() => setConfirmSubmitOpen(true)} disabled={interactionDisabled}>
            {submitting ? "Submitting…" : "Submit test"}
          </Button>
        )}
      </div>

      {submitError && (
        <p className="rounded-xl bg-error-container/30 px-4 py-3 text-body-sm font-semibold text-error" role="alert">
          {submitError}
        </p>
      )}

      <ConfirmationDialog
        open={confirmSubmitOpen}
        title="Submit test?"
        description={`You answered ${answeredCount} of ${questions.length} questions. You cannot change your answers after submitting.`}
        confirmLabel="Submit test"
        pending={submitting}
        onCancel={() => setConfirmSubmitOpen(false)}
        onConfirm={() => {
          setConfirmSubmitOpen(false);
          void performSubmit();
        }}
      />
    </div>
  );
}

function secondsUntil(expiresAt: string): number {
  const expiryTime = Date.parse(expiresAt);
  if (!Number.isFinite(expiryTime)) return 0;
  return Math.max(0, Math.ceil((expiryTime - Date.now()) / 1_000));
}

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formDataWithAnswers(
  attemptId: string,
  questions: LearnerQuestionDto[],
  answers: Record<string, string>,
): FormData {
  const formData = new FormData();
  formData.set("attemptId", attemptId);
  formData.set(
    "answers",
    JSON.stringify(questions.map((question) => ({ questionId: question.id, answer: answers[question.id] ?? "" }))),
  );
  return formData;
}
