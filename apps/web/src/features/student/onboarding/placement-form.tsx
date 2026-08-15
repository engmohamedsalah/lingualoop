"use client";

import { Button, GlassCard } from "@lingualoop/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { PlacementQuestion } from "./service";
import { submitPlacementAction } from "./actions";

export function PlacementForm({ attemptId, questions }: { attemptId: string; questions: PlacementQuestion[] }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const allAnswered = questions.length > 0 && questions.every((question) => answers[question.id]);

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await submitPlacementAction({
          attemptId,
          answers: questions.map((question) => ({ questionId: question.id, answer: answers[question.id] })),
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        router.push(result.nextHref);
        router.refresh();
      } catch {
        setError("We could not save your placement. Try again.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {questions.map((question, index) => (
        <GlassCard key={question.id} className="p-6">
          <fieldset>
            <legend className="text-title-sm"><span className="mr-2 text-primary">{index + 1}.</span>{question.prompt}</legend>
            <p className="mt-1 text-label-caps font-semibold uppercase tracking-wider text-on-surface-variant">{question.skill}</p>
            <div className="mt-4 grid gap-2">
              {question.options.map((option) => (
                <label key={option} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-body-sm ${answers[question.id] === option ? "border-primary bg-primary-container/10" : "border-outline-variant/40"}`}>
                  <input type="radio" name={question.id} value={option} checked={answers[question.id] === option} onChange={() => setAnswers((current) => ({ ...current, [question.id]: option }))} />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>
        </GlassCard>
      ))}
      {error ? <p role="alert" className="text-body-sm text-error">{error}</p> : null}
      <Button type="button" disabled={!allAnswered || pending} onClick={submit}>{pending ? "Scoring…" : "Finish placement"}</Button>
    </div>
  );
}
