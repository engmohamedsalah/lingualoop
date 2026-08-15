"use client";

import { useState, useTransition } from "react";
import { Button, GlassCard, Input, Label, Select } from "@lingualoop/ui";
import { CEFR_LEVELS } from "@lingualoop/types";
import type { QuestionType, Skill } from "@lingualoop/types";
import { createTestAction, updateTestAction } from "./actions";
import { Icon } from "@/components/icon";
import { EditorActionBar } from "@/components/editor-action-bar";

export interface QuestionDraft {
  id: string;
  type: QuestionType;
  prompt: string;
  passage: string;
  skill: Skill;
  cefrLevel: string;
  points: number;
  options: string[];
  answer: string;
}

export interface TestBuilderInitial {
  id: string;
  title: string;
  instructions: string;
  cefrLevel: string;
  timeLimitMin: number;
  shuffle: boolean;
  status: string;
  hasPublishedVersion?: boolean;
  questions: QuestionDraft[];
}

const TYPES: QuestionType[] = ["mcq", "gapFill", "reading", "writing", "listening"];
const SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

let draftSequence = 0;

function draftId(): string {
  draftSequence += 1;
  return `question-draft-${draftSequence}`;
}

function blankQuestion(): QuestionDraft {
  return { id: draftId(), type: "mcq", prompt: "", passage: "", skill: "Reading", cefrLevel: "B1", points: 1, options: ["", "", "", ""], answer: "" };
}

export function TestBuilder({ initial }: { initial?: TestBuilderInitial }) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [cefrLevel, setCefrLevel] = useState(initial?.cefrLevel ?? "B1");
  const [timeLimitMin, setTimeLimitMin] = useState(initial?.timeLimitMin ?? 10);
  const [shuffle, setShuffle] = useState(initial?.shuffle ?? false);
  const editingPublishedVersion = initial?.hasPublishedVersion ?? initial?.status === "published";
  const [questions, setQuestions] = useState<QuestionDraft[]>(initial?.questions ?? [blankQuestion()]);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [, startTransition] = useTransition();

  function update(idx: number, patch: Partial<QuestionDraft>) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function moveQuestion(idx: number, direction: -1 | 1) {
    setQuestions((previous) => {
      const target = idx + direction;
      if (target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      const current = next[idx];
      const replacement = next[target];
      if (!current || !replacement) return previous;
      next[idx] = replacement;
      next[target] = current;
      return next;
    });
  }

  function duplicateQuestion(idx: number) {
    setQuestions((previous) => {
      const source = previous[idx];
      if (!source) return previous;
      const next = [...previous];
      next.splice(idx + 1, 0, { ...source, id: draftId(), options: [...source.options] });
      return next;
    });
  }

  function saveTest(publishNow: boolean) {
    if (!title.trim()) return setResult({ ok: false, msg: "Give the test a title." });
    if (questions.some((q) => !q.prompt.trim())) return setResult({ ok: false, msg: "Every question needs a prompt." });
    if (questions.some((q) => q.type === "mcq" && !q.answer)) return setResult({ ok: false, msg: "Mark the correct answer for each MCQ." });

    setPending(true);
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("title", title);
        fd.set("instructions", instructions);
        fd.set("cefrLevel", cefrLevel);
        fd.set("timeLimitMin", String(timeLimitMin));
        fd.set("shuffle", String(shuffle));
        fd.set("publish", String(publishNow));
        if (initial) fd.set("testId", initial.id);
        // MCQ answers are stored as the correct option TEXT (the same contract grading expects).
        const payload = questions.map((q) =>
          q.type === "mcq"
            ? { ...q, answer: q.options[Number(q.answer)] ?? q.answer }
            : q,
        );
        fd.set("questions", JSON.stringify(payload));
        const res = initial ? await updateTestAction(fd) : await createTestAction(fd);
        setResult(
          res.ok
            ? { ok: true, msg: res.published ? "Test version published. Assign it when you are ready." : "Draft saved. You can safely return later." }
            : { ok: false, msg: res.error },
        );
      } catch {
        setResult({ ok: false, msg: "Something went wrong — try again." });
      } finally {
        setPending(false);
      }
    });
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-headline-md">{initial ? "Edit test" : "Test Builder"}</h1>
        <p className="text-body-sm text-on-surface-variant">
          Build questions and answer keys, save a recoverable draft, then publish a sealed version.
        </p>
      </header>

      <GlassCard className="flex flex-col gap-4 p-6">
        <div>
          <Label htmlFor="test-title">Test title</Label>
          <Input id="test-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Vocabulary Quiz — The Cashless Future" />
        </div>
        <div>
          <Label htmlFor="test-instructions">Instructions (shown before students start)</Label>
          <Input id="test-instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Read each question carefully…" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="test-level">CEFR level</Label>
            <Select id="test-level" value={cefrLevel} onChange={(e) => setCefrLevel(e.target.value)}>
              {CEFR_LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="test-time-limit">Time limit</Label>
            <Select id="test-time-limit" value={timeLimitMin} onChange={(e) => setTimeLimitMin(Number(e.target.value))}>
              {[5, 10, 15, 20, 30, 60].map((m) => (
                <option key={m} value={m}>{m} minutes</option>
              ))}
            </Select>
          </div>
        </div>
        <label className="flex items-center gap-2 text-body-sm font-semibold">
          <input
            type="checkbox"
            checked={shuffle}
            onChange={(event) => setShuffle(event.target.checked)}
            className="accent-[#ab3500]"
          />
          Shuffle question order for each attempt
        </label>
      </GlassCard>

      <div className="flex flex-col gap-4">
        {questions.map((q, idx) => (
          <GlassCard key={q.id} className="flex flex-col gap-3 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container/20 text-body-sm font-bold text-primary">
                {idx + 1}
              </span>
              <Select
                aria-label={`Question ${idx + 1} type`}
                className="!w-44"
                value={q.type}
                onChange={(e) => update(idx, { type: e.target.value as QuestionType })}
              >
                {TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
              <button
                type="button"
                onClick={() => moveQuestion(idx, -1)}
                disabled={idx === 0}
                className="ml-auto rounded-lg px-2 py-1 text-body-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-30"
                aria-label={`Move question ${idx + 1} up`}
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => moveQuestion(idx, 1)}
                disabled={idx === questions.length - 1}
                className="rounded-lg px-2 py-1 text-body-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-30"
                aria-label={`Move question ${idx + 1} down`}
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => duplicateQuestion(idx)}
                className="rounded-lg px-2 py-1 text-body-sm font-semibold text-primary hover:bg-primary-container/10"
                aria-label={`Duplicate question ${idx + 1}`}
              >
                Duplicate
              </button>
              <button type="button" onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))} className="text-on-surface-variant hover:text-error" aria-label={`Delete question ${idx + 1}`}>
                <Icon name="delete" className="h-5 w-5" />
              </button>
            </div>

            {q.type === "reading" && (
              <div>
                <Label htmlFor={`question-${idx}-passage`}>Passage</Label>
                <textarea
                  id={`question-${idx}-passage`}
                  rows={3}
                  value={q.passage}
                  onChange={(e) => update(idx, { passage: e.target.value })}
                  placeholder="Paste the reading passage…"
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest/60 px-4 py-2.5 focus:border-primary focus:outline-none"
                />
              </div>
            )}

            <div>
              <Label htmlFor={`question-${idx}-prompt`}>Prompt</Label>
              <textarea
                id={`question-${idx}-prompt`}
                rows={2}
                value={q.prompt}
                onChange={(e) => update(idx, { prompt: e.target.value })}
                placeholder={q.type === "gapFill" ? 'Use ___ for the blank, e.g. "She pays by ___ wallet."' : "Question text…"}
                className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest/60 px-4 py-2.5 focus:border-primary focus:outline-none"
              />
            </div>

            {q.type === "mcq" && (
              <div className="flex flex-col gap-2">
                {q.options.map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <input
                      aria-label={`Question ${idx + 1} option ${oi + 1} is correct`}
                      type="radio"
                      name={`correct-${idx}`}
                      checked={q.answer === String(oi)}
                      onChange={() => update(idx, { answer: String(oi) })}
                      className="accent-[#ab3500]"
                      title="Mark correct"
                    />
                    <Input aria-label={`Question ${idx + 1} option ${oi + 1}`} value={opt} onChange={(e) => update(idx, { options: q.options.map((o, j) => (j === oi ? e.target.value : o)) })} placeholder={`Option ${oi + 1}`} />
                  </div>
                ))}
              </div>
            )}
            {q.type === "gapFill" && (
              <div>
                <Label htmlFor={`question-${idx}-answer`}>Correct answer</Label>
                <Input id={`question-${idx}-answer`} value={q.answer} onChange={(e) => update(idx, { answer: e.target.value })} placeholder="e.g. digital" />
              </div>
            )}
            {(q.type === "writing" || q.type === "listening") && (
              <div>
                <Label htmlFor={`question-${idx}-answer`}>{q.type === "writing" ? "Rubric / answer key" : "Expected answer"}</Label>
                <Input id={`question-${idx}-answer`} value={q.answer} onChange={(e) => update(idx, { answer: e.target.value })} placeholder="Criteria or expected answer" />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Select aria-label={`Question ${idx + 1} skill`} className="!w-36" value={q.skill} onChange={(e) => update(idx, { skill: e.target.value as Skill })}>
                {SKILLS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
              <Select aria-label={`Question ${idx + 1} CEFR level`} className="!w-24" value={q.cefrLevel} onChange={(e) => update(idx, { cefrLevel: e.target.value })}>
                {CEFR_LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </Select>
              <label className="ml-auto flex items-center gap-2 text-label-caps font-semibold text-on-surface-variant">
                Points
                <Input
                  type="number"
                  min={1}
                  className="!w-20"
                  value={q.points}
                  onChange={(e) => update(idx, { points: Math.max(1, Number(e.target.value) || 1) })}
                />
              </label>
            </div>
          </GlassCard>
        ))}
      </div>

      <Button variant="soft" onClick={() => setQuestions((prev) => [...prev, blankQuestion()])} className="self-start">
        <Icon name="add" className="h-[18px] w-[18px]" /> Add question
      </Button>

      {result && (
        <p className={`rounded-xl px-4 py-3 text-body-sm font-semibold ${result.ok ? "bg-tertiary/10 text-tertiary" : "bg-error-container/30 text-error"}`}>
          {result.msg}
        </p>
      )}

      {previewOpen ? (
        <section role="region" aria-label="Test preview">
        <GlassCard className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Learner preview</p>
              <h2 className="mt-2 text-title-sm">Preview: {title.trim() || "Untitled test"}</h2>
            </div>
            <Button type="button" variant="ghost" onClick={() => setPreviewOpen(false)}>Close preview</Button>
          </div>
          <p className="mt-3 text-body-sm text-on-surface-variant">{instructions || "No instructions yet."}</p>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-body-sm">
            {questions.map((question) => (
              <li key={question.id}>
                <span className="font-semibold">{question.prompt || "Question prompt not written yet"}</span>
                {question.type === "mcq" ? <ul className="mt-1 list-disc pl-5 text-on-surface-variant">{question.options.map((option, index) => <li key={index}>{option || `Option ${index + 1}`}</li>)}</ul> : null}
              </li>
            ))}
          </ol>
        </GlassCard>
        </section>
      ) : null}

      <EditorActionBar
        pending={pending}
        disabled={questions.length === 0}
        onPreview={() => setPreviewOpen(true)}
        onSaveDraft={() => saveTest(false)}
        onPublish={() => saveTest(true)}
        publishLabel={editingPublishedVersion ? "Publish new version" : "Publish test"}
      />
    </div>
  );
}
