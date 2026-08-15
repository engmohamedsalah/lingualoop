"use client";

import { Button, GlassCard, Label, Textarea } from "@lingualoop/ui";
import { useState, useTransition } from "react";
import { submitWritingAction } from "./extended-actions";

function attemptId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `writing_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function WritingPractice({ cardId, prompt }: { cardId: string; prompt: string }) {
  const [id] = useState(attemptId);
  const [response, setResponse] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof submitWritingAction>> | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const next = await submitWritingAction({ attemptId: id, cardId, prompt, response });
        setResult(next);
        if (!next.ok) setError(next.error);
      } catch {
        setError("Feedback is temporarily unavailable. Your text is still here; try again.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <GlassCard className="p-6"><p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Writing prompt</p><h1 className="mt-2 text-title-lg">{prompt}</h1></GlassCard>
      <div><Label htmlFor="writing-response">Your response</Label><Textarea id="writing-response" rows={12} value={response} onChange={(event) => setResponse(event.target.value)} disabled={Boolean(result?.ok)} placeholder="Develop your answer with reasons and examples…" /></div>
      <div className="flex items-center justify-between gap-3"><p className="text-body-sm text-on-surface-variant">{response.trim().split(/\s+/).filter(Boolean).length} words</p><Button type="button" onClick={submit} disabled={pending || response.trim().length < 20 || Boolean(result?.ok)}>{pending ? "Saving and grading…" : "Get feedback"}</Button></div>
      {error ? <p role="alert" className="rounded-xl bg-error/10 p-3 text-body-sm text-error">{error}</p> : null}
      {result?.ok ? <GlassCard className="p-6"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-title-sm">Estimated feedback</h2><span className="rounded-full bg-primary-container/20 px-3 py-1 text-body-sm font-semibold text-primary">{result.result.provenance === "ai" ? "AI-assisted" : "Local fallback"}</span></div><p className="mt-3 text-body-sm">CEFR {result.result.feedback.cefr} · estimated band {result.result.feedback.band}</p><p role="status" className="mt-3">{result.result.feedback.feedback}</p>{result.result.limitation ? <p className="mt-3 text-body-sm text-on-surface-variant">{result.result.limitation}</p> : null}{result.result.feedback.corrections.length ? <ul className="mt-3 list-disc space-y-1 pl-5 text-body-sm">{result.result.feedback.corrections.map((item) => <li key={item}>{item}</li>)}</ul> : null}</GlassCard> : null}
    </div>
  );
}
