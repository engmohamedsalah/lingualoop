"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button, Chip, GlassCard, Input, Label, Select, Textarea } from "@lingualoop/ui";
import { ASPECT_FIELDS, ASPECT_HINTS, CEFR_LEVELS } from "@lingualoop/types";
import type { Aspect, NewLearningItemInput, Skill, TeacherPrepSuggestion } from "@lingualoop/types";
import { aiSuggestAction, createLessonAction } from "./actions";

const SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];
const ASPECTS = Object.keys(ASPECT_FIELDS) as Aspect[];

interface ItemDraft {
  aspect: Aspect;
  fields: Record<string, string>;
  cefrLevel: string;
  skill: Skill;
}

export function LessonBuilder() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [objective, setObjective] = useState("");
  const [cefrLevel, setCefrLevel] = useState("B1");
  const [skills, setSkills] = useState<Skill[]>(["Reading", "Listening"]);
  const [aspect, setAspect] = useState<Aspect>("Vocabulary");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [resources, setResources] = useState<{ url: string; title: string }[]>([]);
  const [resourceUrl, setResourceUrl] = useState("");
  const [topic, setTopic] = useState("");
  const [pending, setPending] = useState(false);
  const [aiPending, setAiPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [publish, setPublish] = useState(false);
  const [published, setPublished] = useState(false);
  const [_, startTransition] = useTransition();

  const fields = ASPECT_FIELDS[aspect];

  function addItem() {
    const missing = fields.find((f) => f.req && !(fieldValues[f.id] ?? "").trim());
    if (missing) {
      setResult({ ok: false, msg: `"${missing.label}" is required for ${aspect}.` });
      return;
    }
    const cleaned: Record<string, string> = {};
    for (const f of fields) cleaned[f.id] = (fieldValues[f.id] ?? "").trim();
    setItems((prev) => [...prev, { aspect, fields: cleaned, cefrLevel, skill: skills[0] ?? "Reading" }]);
    setFieldValues({});
    setResult(null);
  }

  function aiSuggest() {
    if (topic.trim().length < 3) return;
    // Never silently replace existing work.
    if ((title.trim() || items.length > 0) && !window.confirm("Replace the current title and items with the AI suggestion?")) return;
    setAiPending(true);
    setResult(null);
    startTransition(async () => {
      try {
        const suggestion: TeacherPrepSuggestion = await aiSuggestAction(topic);
        setTitle(suggestion.title);
        setObjective(suggestion.objective);
        setItems(suggestion.items.map((it: NewLearningItemInput) => ({ ...it, fields: it.fields })));
        setResult({ ok: true, msg: "Suggestion ready — review and edit before publishing." });
      } catch {
        setResult({ ok: false, msg: "Couldn't get a suggestion right now — try again in a moment." });
      } finally {
        setAiPending(false);
      }
    });
  }

  function publishLesson() {
    setPending(true);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("title", title);
      fd.set("description", description);
      fd.set("objective", objective);
      fd.set("cefrLevel", cefrLevel);
      fd.set("skills", JSON.stringify(skills));
      fd.set("items", JSON.stringify(items));
      fd.set("resources", JSON.stringify(resources));
      fd.set("publish", String(publish));
      const res = await createLessonAction(fd);
      setPending(false);
      if (res.ok) {
        setPublished(true);
        setResult({ ok: true, msg: publish ? "Lesson published! Students were notified." : "Draft saved — publish it from here anytime." });
      } else {
        setResult({ ok: false, msg: res.error });
      }
    });
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Lesson Builder</h1>
        <p className="text-body-sm text-on-surface-variant">
          Compose a lesson — details, items (each aspect gets its own form), resources — then publish to your class.
        </p>
      </header>

      {/* AI assistant */}
      <GlassCard className="border-l-4 border-l-tertiary p-6">
        <div className="mb-2 flex items-center gap-2">
          <span className="material-symbols-outlined text-tertiary" data-weight="fill">auto_awesome</span>
          <h2 className="text-title-sm">AI lesson-prep assistant</h2>
          <span className="rounded-full bg-tertiary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-tertiary">optional</span>
        </div>
        <div className="flex gap-2">
          <Input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. climate change, job interviews, travel…"
          />
          <Button variant="soft" onClick={aiSuggest} disabled={aiPending || topic.trim().length < 3}>
            {aiPending ? "Thinking…" : "Suggest content"}
          </Button>
        </div>
        <p className="mt-2 text-body-sm text-on-surface-variant">
          Works with AI or a built-in starter bank — you review everything before saving.
        </p>
      </GlassCard>

      {/* Details */}
      <GlassCard className="flex flex-col gap-4 p-6">
        <h2 className="text-title-sm">Details</h2>
        <div>
          <Label>Lesson title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. The Cashless Future" />
        </div>
        <div>
          <Label>Short description</Label>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Shown on the student's lesson card" />
        </div>
        <div>
          <Label>Learning objective</Label>
          <Input value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="What students will be able to do" />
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
            <Label>Target skills</Label>
            <div className="flex flex-wrap gap-2">
              {SKILLS.map((s) => (
                <Chip
                  key={s}
                  active={skills.includes(s)}
                  onClick={() => setSkills((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]))}
                >
                  {s}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Items composer (type-aware) */}
      <GlassCard className="flex flex-col gap-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-title-sm">Items</h2>
          <span className="rounded-full bg-primary-container/15 px-3 py-1 text-body-sm font-semibold text-primary">{items.length} added</span>
        </div>

        <div>
          <Label>Aspect</Label>
          <div className="flex flex-wrap gap-2">
            {ASPECTS.map((a) => (
              <Chip key={a} active={aspect === a} onClick={() => { setAspect(a); setFieldValues({}); }}>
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
                <Select value={fieldValues[f.id] ?? ""} onChange={(e) => setFieldValues((v) => ({ ...v, [f.id]: e.target.value }))}>
                  <option value="">—</option>
                  {f.options?.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </Select>
              ) : f.type === "textarea" ? (
                <Textarea rows={2} value={fieldValues[f.id] ?? ""} onChange={(e) => setFieldValues((v) => ({ ...v, [f.id]: e.target.value }))} placeholder={f.ph} />
              ) : f.type === "audio" ? (
                <div className="flex gap-2">
                  <Input value={fieldValues[f.id] ?? ""} onChange={(e) => setFieldValues((v) => ({ ...v, [f.id]: e.target.value }))} placeholder={f.ph} />
                  <Button variant="soft" type="button">
                    <span className="material-symbols-outlined text-[18px]">play_circle</span> Preview
                  </Button>
                </div>
              ) : (
                <Input value={fieldValues[f.id] ?? ""} onChange={(e) => setFieldValues((v) => ({ ...v, [f.id]: e.target.value }))} placeholder={f.ph} />
              )}
            </div>
          ))}
          <p className="text-label-caps text-on-surface-variant/70">{ASPECT_HINTS[aspect]}</p>
          <div>
            <Button variant="soft" onClick={addItem} type="button">
              <span className="material-symbols-outlined text-[18px]">add</span> Add {aspect.toLowerCase()} item
            </Button>
          </div>
        </div>

        {items.length > 0 && (
          <ul className="flex flex-col divide-y divide-outline-variant/20">
            {items.map((item, i) => (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.fields.f1 ?? item.aspect}</p>
                  <p className="text-body-sm text-on-surface-variant">{item.aspect} · {item.cefrLevel}</p>
                </div>
                <button
                  onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}
                  className="text-on-surface-variant hover:text-error"
                  aria-label="Remove item"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      {/* Resources */}
      <GlassCard className="flex flex-col gap-3 p-6">
        <h2 className="text-title-sm">Resources</h2>
        <div className="flex gap-2">
          <Input
            value={resourceUrl}
            onChange={(e) => setResourceUrl(e.target.value)}
            placeholder="Paste a link (YouTube, article…) and press Add"
          />
          <Button
            variant="soft"
            type="button"
            onClick={() => {
              if (resourceUrl.trim()) {
                setResources((prev) => [...prev, { url: resourceUrl.trim(), title: resourceUrl.trim().slice(0, 48) }]);
                setResourceUrl("");
              }
            }}
          >
            Add
          </Button>
        </div>
        {resources.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {resources.map((r, i) => (
              <li key={i} className="flex items-center gap-2 rounded-xl bg-surface-container-lowest/60 px-4 py-2 text-body-sm">
                <span className="material-symbols-outlined text-tertiary">link</span>
                <span className="truncate">{r.url}</span>
                <button className="ml-auto text-on-surface-variant hover:text-error" onClick={() => setResources((p) => p.filter((_, j) => j !== i))}>✕</button>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      {result && (
        <p className={`rounded-xl px-4 py-3 text-body-sm font-semibold ${result.ok ? "bg-tertiary/10 text-tertiary" : "bg-error-container/30 text-error"}`}>
          {result.msg}
        </p>
      )}

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-body-sm font-semibold">
          <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="accent-[#ab3500]" />
          Publish now (notify students)
        </label>
        <Button className="ml-auto px-8" onClick={publishLesson} disabled={pending || published || items.length === 0}>
          <span className="material-symbols-outlined text-[18px]">send</span>
          {pending ? "Saving…" : published ? "Saved ✓" : publish ? "Publish lesson" : "Save draft"}
        </Button>
      </div>

      {result?.ok && (
        <p className="text-body-sm text-on-surface-variant">
          <Link href="/teach" className="text-primary hover:underline">Back to dashboard →</Link>
        </p>
      )}
    </div>
  );
}
