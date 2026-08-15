"use client";

import { useMemo, useState, useTransition } from "react";
import { Button, GlassCard, Input, Label, Textarea } from "@lingualoop/ui";
import { gradeAttemptAction } from "./actions";

interface GradingQuestion {
  id: string;
  prompt: string;
  rubric: string;
  learnerAnswer: string;
  points: number;
  skill: string;
  grade: { points: number; feedback: string } | null;
}

export function GradingForm({
  attemptId,
  questions,
  locked,
}: {
  attemptId: string;
  questions: GradingQuestion[];
  locked: boolean;
}) {
  const [grades, setGrades] = useState(() => Object.fromEntries(questions.map((question) => [question.id, {
    points: question.grade?.points ?? 0,
    feedback: question.grade?.feedback ?? "",
  }])));
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const total = useMemo(() => questions.reduce((sum, question) => sum + (grades[question.id]?.points ?? 0), 0), [grades, questions]);

  function submit() {
    const formData = new FormData();
    formData.set("attemptId", attemptId);
    formData.set("grades", JSON.stringify(questions.map((question) => ({
      questionId: question.id,
      points: grades[question.id]?.points ?? 0,
      feedback: grades[question.id]?.feedback ?? "",
    }))));
    startTransition(async () => {
      try {
        setResult(await gradeAttemptAction(formData));
      } catch {
        setResult({ ok: false, message: "Grades could not be saved. Try again." });
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {questions.map((question, index) => (
        <GlassCard key={question.id} className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="text-label-caps text-on-surface-variant">{question.skill} · response {index + 1}</p><h2 className="mt-1 text-title-sm">{question.prompt}</h2></div>
            <span className="rounded-full bg-primary-container/20 px-3 py-1 text-body-sm font-semibold text-primary">{question.points} points</span>
          </div>
          <div className="mt-4 rounded-xl bg-surface-container-low p-4"><p className="text-label-caps text-on-surface-variant">Student answer</p><p className="mt-1 whitespace-pre-wrap text-body-sm">{question.learnerAnswer}</p></div>
          <details className="mt-3 text-body-sm"><summary className="cursor-pointer font-semibold text-primary">Show teacher rubric</summary><p className="mt-2 rounded-xl bg-amber-50 p-3 text-amber-900">{question.rubric || "No rubric provided."}</p></details>
          <div className="mt-4 grid gap-4 sm:grid-cols-[10rem_1fr]">
            <div><Label htmlFor={`points-${question.id}`}>Points</Label><Input id={`points-${question.id}`} type="number" min={0} max={question.points} disabled={locked} value={grades[question.id]?.points ?? 0} onChange={(event) => setGrades((current) => ({ ...current, [question.id]: { ...current[question.id]!, points: Number(event.target.value) } }))} /></div>
            <div><Label htmlFor={`feedback-${question.id}`}>Feedback</Label><Textarea id={`feedback-${question.id}`} rows={3} maxLength={2000} disabled={locked} value={grades[question.id]?.feedback ?? ""} onChange={(event) => setGrades((current) => ({ ...current, [question.id]: { ...current[question.id]!, feedback: event.target.value } }))} /></div>
          </div>
        </GlassCard>
      ))}
      <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant/40 bg-white/95 p-4 shadow-xl">
        <p className="font-semibold">Manual points: {total}/{questions.reduce((sum, question) => sum + question.points, 0)}</p>
        <Button type="button" onClick={submit} disabled={pending || locked}>{locked ? "Result finalized" : pending ? "Saving…" : "Finalize grades"}</Button>
      </div>
      {result ? <p role="status" className={`text-body-sm ${result.ok ? "text-tertiary" : "text-error"}`}>{result.message}</p> : null}
    </div>
  );
}
