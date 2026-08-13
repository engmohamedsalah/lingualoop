"use client";

import { useState, useTransition } from "react";
import { Button, GlassCard, Input, Label, Select } from "@lingualoop/ui";
import { CEFR_LEVELS } from "@lingualoop/types";
import type { QuestionType, Skill } from "@lingualoop/types";
import { createTestAction } from "./actions";

interface QuestionDraft {
  type: QuestionType;
  prompt: string;
  passage: string;
  skill: Skill;
  cefrLevel: string;
  points: number;
  options: string[];
  answer: string;
}

const TYPES: QuestionType[] = ["mcq", "gapFill", "reading", "writing", "listening"];
const SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

function blankQuestion(): QuestionDraft {
  return { type: "mcq", prompt: "", passage: "", skill: "Reading", cefrLevel: "B1", points: 1, options: ["", "", "", ""], answer: "" };
}

export function TestBuilder() {
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [cefrLevel, setCefrLevel] = useState("B1");
  const [timeLimitMin, setTimeLimitMin] = useState(10);
  const [questions, setQuestions] = useState<QuestionDraft[]>([blankQuestion()]);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [_, startTransition] = useTransition();

  function update(idx: number, patch: Partial<QuestionDraft>) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function publish() {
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
        // MCQ answers are stored as the correct option TEXT (the same contract grading expects).
        const payload = questions.map((q) =>
          q.type === "mcq"
            ? { ...q, answer: q.options[Number(q.answer)] ?? q.answer }
            : q,
        );
        fd.set("questions", JSON.stringify(payload));
        const res = await createTestAction(fd);
        setResult(res.ok ? { ok: true, msg: "Test published and assigned to your class." } : { ok: false, msg: res.error });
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
        <h1 className="text-headline-md">Test Builder</h1>
        <p className="text-body-sm text-on-surface-variant">Build a test — questions, answer keys — then publish to your class.</p>
      </header>

      <GlassCard className="flex flex-col gap-4 p-6">
        <div>
          <Label>Test title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Vocabulary Quiz — The Cashless Future" />
        </div>
        <div>
          <Label>Instructions (shown before students start)</Label>
          <Input value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Read each question carefully…" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>CEFR level</Label>
            <Select value={cefrLevel} onChange={(e) => setCefrLevel(e.target.value)}>
              {CEFR_LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Time limit</Label>
            <Select value={timeLimitMin} onChange={(e) => setTimeLimitMin(Number(e.target.value))}>
              {[5, 10, 15, 20, 30, 60].map((m) => (
                <option key={m} value={m}>{m} minutes</option>
              ))}
            </Select>
          </div>
        </div>
      </GlassCard>

      <div className="flex flex-col gap-4">
        {questions.map((q, idx) => (
          <GlassCard key={idx} className="flex flex-col gap-3 p-6">
            <div className="flex items-center justify-between">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container/20 text-body-sm font-bold text-primary">
                {idx + 1}
              </span>
              <Select
                className="!w-44"
                value={q.type}
                onChange={(e) => update(idx, { type: e.target.value as QuestionType })}
              >
                {TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
              <button onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))} className="text-on-surface-variant hover:text-error" aria-label="Delete question">
                <span className="material-symbols-outlined">delete</span>
              </button>
            </div>

            {q.type === "reading" && (
              <div>
                <Label>Passage</Label>
                <textarea
                  rows={3}
                  value={q.passage}
                  onChange={(e) => update(idx, { passage: e.target.value })}
                  placeholder="Paste the reading passage…"
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest/60 px-4 py-2.5 focus:border-primary focus:outline-none"
                />
              </div>
            )}

            <div>
              <Label>Prompt</Label>
              <textarea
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
                      type="radio"
                      name={`correct-${idx}`}
                      checked={q.answer === String(oi)}
                      onChange={() => update(idx, { answer: String(oi) })}
                      className="accent-[#ab3500]"
                      title="Mark correct"
                    />
                    <Input value={opt} onChange={(e) => update(idx, { options: q.options.map((o, j) => (j === oi ? e.target.value : o)) })} placeholder={`Option ${oi + 1}`} />
                  </div>
                ))}
              </div>
            )}
            {q.type === "gapFill" && (
              <div>
                <Label>Correct answer</Label>
                <Input value={q.answer} onChange={(e) => update(idx, { answer: e.target.value })} placeholder="e.g. digital" />
              </div>
            )}
            {(q.type === "writing" || q.type === "listening") && (
              <div>
                <Label>{q.type === "writing" ? "Rubric / answer key" : "Expected answer"}</Label>
                <Input value={q.answer} onChange={(e) => update(idx, { answer: e.target.value })} placeholder="Criteria or expected answer" />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Select className="!w-36" value={q.skill} onChange={(e) => update(idx, { skill: e.target.value as Skill })}>
                {SKILLS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
              <Select className="!w-24" value={q.cefrLevel} onChange={(e) => update(idx, { cefrLevel: e.target.value })}>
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
        <span className="material-symbols-outlined text-[18px]">add</span> Add question
      </Button>

      {result && (
        <p className={`rounded-xl px-4 py-3 text-body-sm font-semibold ${result.ok ? "bg-tertiary/10 text-tertiary" : "bg-error-container/30 text-error"}`}>
          {result.msg}
        </p>
      )}

      <Button className="self-end px-8" onClick={publish} disabled={pending}>
        <span className="material-symbols-outlined text-[18px]">send</span>
        {pending ? "Publishing…" : "Publish test"}
      </Button>
    </div>
  );
}
