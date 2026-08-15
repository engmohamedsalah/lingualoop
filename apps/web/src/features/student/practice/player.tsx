"use client";

import { Button, GlassCard } from "@lingualoop/ui";
import type { PracticePrompt, PracticeRating } from "@lingualoop/types";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { submitPracticeAction } from "./actions";

const ratings: Array<{ rating: PracticeRating; label: string; shortcut: string }> = [
  { rating: "again", label: "Again", shortcut: "1" },
  { rating: "hard", label: "Hard", shortcut: "2" },
  { rating: "good", label: "Good", shortcut: "3" },
  { rating: "easy", label: "Easy", shortcut: "4" },
];

function createAttemptId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `attempt_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function PracticePlayer({ prompt }: { prompt: PracticePrompt }) {
  const [revealed, setRevealed] = useState(false);
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attemptId] = useState(createAttemptId);

  const submit = useCallback(async (rating: PracticeRating) => {
    if (!revealed || pending || completed) return;
    setPending(true);
    setError(null);
    try {
      const result = await submitPracticeAction({
        attemptId,
        cardId: prompt.cardId,
        mode: prompt.mode,
        rating,
        answer: { revealed: true },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCompleted(true);
      setMessage(result.message);
    } catch {
      setError("We could not save your answer. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }, [attemptId, completed, pending, prompt.cardId, prompt.mode, revealed]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!revealed || pending || completed) return;
      const option = ratings.find((candidate) => candidate.shortcut === event.key);
      if (option) void submit(option.rating);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [completed, pending, revealed, submit]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header>
        <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">
          {prompt.aspect} · {prompt.skill} · {prompt.cefrLevel}
        </p>
        <h1 className="mt-1 text-headline-md">Review</h1>
      </header>

      <GlassCard className="min-h-72 p-8 text-center">
        <p className="text-title-lg font-bold text-on-surface">{prompt.front}</p>
        {prompt.context ? <p className="mt-3 text-body-sm text-on-surface-variant">{prompt.context}</p> : null}
        {revealed ? (
          <div className="mt-8 border-t border-outline-variant/30 pt-8">
            <p className="text-title-sm text-primary">{prompt.back}</p>
          </div>
        ) : (
          <Button type="button" className="mt-10" onClick={() => setRevealed(true)}>
            Reveal answer
          </Button>
        )}
      </GlassCard>

      {revealed ? (
        <section aria-label="Rate your answer">
          <p className="mb-3 text-center text-body-sm text-on-surface-variant">How well did you remember it?</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {ratings.map((option) => (
              <Button
                key={option.rating}
                type="button"
                variant={option.rating === "good" ? "primary" : "soft"}
                disabled={pending || completed}
                onClick={() => void submit(option.rating)}
                aria-label={`${option.label} (${option.shortcut})`}
              >
                {option.label} <span aria-hidden="true" className="opacity-60">{option.shortcut}</span>
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      {error ? <p role="alert" className="rounded-xl bg-error/10 p-3 text-center text-body-sm text-error">{error}</p> : null}
      {message ? (
        <div className="rounded-xl bg-tertiary/10 p-4 text-center">
          <p role="status" className="font-semibold text-on-surface">{message}</p>
          <Link href="/app/review" className="mt-2 inline-block text-body-sm font-semibold text-primary hover:underline">
            Continue reviewing →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
