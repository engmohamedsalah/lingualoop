"use client";

import { useState, useTransition } from "react";
import { Button, Chip, GlassCard, Input, Label, Select } from "@lingualoop/ui";
import { ASPECT_FIELDS, ASPECT_HINTS, CEFR_LEVELS } from "@lingualoop/types";
import type { Aspect, NewLearningItemInput, Skill } from "@lingualoop/types";
import { addItemsToLessonAction } from "./actions";

const ASPECTS = Object.keys(ASPECT_FIELDS) as Aspect[];
const SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

export function QuickItems({ lessons }: { lessons: Array<{ id: string; title: string }> }) {
  const [lessonId, setLessonId] = useState(lessons[0]?.id ?? "");
  const [aspect, setAspect] = useState<Aspect>("Vocabulary");
  const [values, setValues] = useState<Record<string, string>>({});
  const [skill, setSkill] = useState<Skill>("Reading");
  const [cefrLevel, setCefrLevel] = useState("B1");
  const [items, setItems] = useState<NewLearningItemInput[]>([]);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [_, startTransition] = useTransition();

  const fields = ASPECT_FIELDS[aspect];

  function add() {
    const missing = fields.find((f) => f.req && !(values[f.id] ?? "").trim());
    if (missing) return setResult(`"${missing.label}" is required for ${aspect}.`);
    const cleaned: Record<string, string> = {};
    for (const f of fields) cleaned[f.id] = (values[f.id] ?? "").trim();
    setItems((prev) => [...prev, { aspect, fields: cleaned, cefrLevel, skill }]);
    setValues({});
    setResult(null);
  }

  function send() {
    if (items.length === 0) return setResult("Add at least one item.");
    setPending(true);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("lessonId", lessonId);
      fd.set("items", JSON.stringify(items));
      const res = await addItemsToLessonAction(fd);
      setPending(false);
      if (res.ok) {
        setResult(`Sent ${items.length} item(s) to the lesson.`);
        setItems([]);
      } else {
        setResult(res.error ?? "Failed.");
      }
    });
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Add Language Items</h1>
        <p className="text-body-sm text-on-surface-variant">
          Each aspect has its own form — vocab is not grammar, grammar is not listening.
        </p>
      </header>

      <GlassCard className="flex flex-col gap-4 p-6">
        <div>
          <Label>Aspect</Label>
          <div className="flex flex-wrap gap-2">
            {ASPECTS.map((a) => (
              <Chip key={a} active={aspect === a} onClick={() => { setAspect(a); setValues({}); }}>
                {a}
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl bg-surface-container-lowest/60 p-4">
          {fields.map((f) => (
            <div key={f.id}>
              <Label>
                {f.label}
                {!f.req && <span className="font-normal normal-case tracking-normal opacity-60"> (optional)</span>}
              </Label>
              {f.type === "select" ? (
                <Select value={values[f.id] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}>
                  <option value="">—</option>
                  {f.options?.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </Select>
              ) : f.type === "textarea" ? (
                <textarea
                  rows={2}
                  value={values[f.id] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
                  placeholder={f.ph}
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest/60 px-4 py-2.5 focus:border-primary focus:outline-none"
                />
              ) : (
                <Input value={values[f.id] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))} placeholder={f.ph} />
              )}
            </div>
          ))}
          <p className="text-label-caps text-on-surface-variant/70">{ASPECT_HINTS[aspect]}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label>Level</Label>
            <Select value={cefrLevel} onChange={(e) => setCefrLevel(e.target.value)}>
              {CEFR_LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Trains skill</Label>
            <Select value={skill} onChange={(e) => setSkill(e.target.value as Skill)}>
              {SKILLS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Attach to lesson</Label>
            <Select value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>{l.title}</option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="soft" onClick={add} type="button">
            <span className="material-symbols-outlined text-[18px]">add</span> Add item
          </Button>
          <Button className="ml-auto" onClick={send} disabled={pending || items.length === 0}>
            <span className="material-symbols-outlined text-[18px]">send</span>
            {pending ? "Sending…" : `Send ${items.length} item(s)`}
          </Button>
        </div>

        {items.length > 0 && (
          <ul className="flex flex-col divide-y divide-outline-variant/20">
            {items.map((item, i) => (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.fields.f1 ?? item.aspect}</p>
                  <p className="text-body-sm text-on-surface-variant">{item.aspect} · {item.cefrLevel} · {item.skill}</p>
                </div>
                <button onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))} className="text-on-surface-variant hover:text-error">✕</button>
              </li>
            ))}
          </ul>
        )}

        {result && <p className="rounded-xl bg-tertiary/10 px-4 py-3 text-body-sm font-semibold text-tertiary">{result}</p>}
      </GlassCard>
    </div>
  );
}
