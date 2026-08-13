"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, GlassCard } from "@lingualoop/ui";
import { SKILL_COLORS } from "@lingualoop/types";
import type { LearnerQuestionDto } from "@lingualoop/types";
import { submitTestAction, type SubmitTestResult } from "@/features/student/actions";

interface RunnerProps {
  test: {
    id: string;
    title: string;
    instructions: string;
    timeLimitMin: number | null;
  };
  questions: LearnerQuestionDto[];
  attemptsAllowed: number;
}

export function TestRunner({ test, questions, attemptsAllowed }: RunnerProps) {
  const router = useRouter();
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SubmitTestResult | null>(null);
  const [pending, startTransition] = useTransition();

  const q = questions[idx];
  if (!q) return <GlassCard className="p-10 text-center">This test has no questions yet.</GlassCard>;

  function submit() {
    const answered = Object.values(answers).filter((v) => (v ?? "").trim() !== "").length;
    if (!window.confirm(`Submit the test? You answered ${answered} of ${questions.length} questions.`)) return;
    startTransition(async () => {
      const res = await submitTestAction(
        FormDataWithAnswers(test.id, questions, answers),
      );
      if (res.ok) setResult(res);
      else window.alert(res.error);
    });
  }

  if (result && result.ok) {
    const perSkill = result.perSkill;
    return (
      <GlassCard className="mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-tertiary/10">
          <span className="material-symbols-outlined text-3xl text-tertiary" data-weight="fill">verified</span>
        </div>
        <h1 className="text-headline-md">Test complete!</h1>
        <p className="mt-1 text-body-md text-on-surface-variant">
          You scored <strong>{result.score}/{result.maxScore}</strong>.
        </p>
        <div className="mt-6 grid gap-3 text-left">
          {Object.entries(perSkill).map(([skill, v]) => (
            <div key={skill} className="flex items-center justify-between rounded-xl bg-surface-container-low px-4 py-3">
              <span className="text-body-sm font-semibold">{skill}</span>
              <span className="text-body-sm">
                {v.correct}/{v.total} correct
              </span>
            </div>
          ))}
        </div>
        {result.manualCount > 0 && (
          <p className="mt-3 text-body-sm text-on-surface-variant">
            {result.manualCount} open question{result.manualCount === 1 ? "" : "s"} (writing/listening/reading) will be
            reviewed by your teacher.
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

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header className="rounded-2xl border border-white/40 bg-white/70 p-6 shadow-glass backdrop-blur-md">
        <h1 className="text-headline-md">{test.title}</h1>
        <p className="text-body-sm text-on-surface-variant">{test.instructions}</p>
        <div className="flex items-center gap-4 text-body-sm text-on-surface-variant">
          <span className="inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">quiz</span>
            {questions.length} questions
          </span>
          {test.timeLimitMin && (
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px]">timer</span>
              {test.timeLimitMin} min
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">replay</span>
            {attemptsAllowed} attempt{attemptsAllowed === 1 ? "" : "s"} allowed
          </span>
          <span className="ml-auto">
            Question {idx + 1} of {questions.length}
          </span>
        </div>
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
            {options.map((opt, i) => {
              const selected = answers[q.id] === String(i);
              return (
                <label
                  key={i}
                  className={`flex cursor-pointer items-center gap-4 rounded-xl border-2 p-4 transition-colors ${
                    selected ? "border-primary bg-primary/5" : "border-outline-variant hover:border-primary/50"
                  }`}
                >
                  <input
                    type="radio"
                    name={`q-${q.id}`}
                    value={String(i)}
                    checked={selected}
                    onChange={() => setAnswers((a) => ({ ...a, [q.id]: String(i) }))}
                    className="sr-only"
                  />
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-label-caps font-bold ${
                      selected ? "border-primary bg-primary text-on-primary" : "border-outline-variant text-on-surface-variant"
                    }`}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="text-body-md">{opt}</span>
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
              onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
              placeholder="Type your answer…"
              className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest/60 px-4 py-3 focus:border-primary focus:outline-none"
            />
          </div>
        )}
      </GlassCard>

      <div className="flex items-center justify-between">
        <Button variant="ghost" disabled={idx === 0} onClick={() => setIdx((i) => i - 1)}>
          ← Previous
        </Button>
        <span className="text-body-sm text-on-surface-variant" aria-live="polite">
          {Object.values(answers).filter((v) => (v ?? "").trim() !== "").length} of {questions.length} answered
        </span>
        {idx < questions.length - 1 ? (
          <Button onClick={() => setIdx((i) => i + 1)}>Next →</Button>
        ) : (
          <Button onClick={submit} disabled={pending}>
            {pending ? "Submitting…" : "Submit test"}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Builds a FormData shaped like the server action expects. */
function FormDataWithAnswers(testId: string, questions: LearnerQuestionDto[], answers: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set("testId", testId);
  const list = questions.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? "" }));
  fd.set("answers", JSON.stringify(list));
  return fd;
}
