"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button, Chip, GlassCard, Input, Label, Select, Textarea } from "@lingualoop/ui";
import { ASPECT_FIELDS, ASPECT_HINTS, CEFR_LEVELS } from "@lingualoop/types";
import type { Aspect, NewLearningItemInput, Skill, TeacherPrepSuggestion } from "@lingualoop/types";
import { aiSuggestAction, createLessonAction, updateLessonAction } from "./actions";
import { ConfirmationDialog } from "@/components/confirmation-dialog";
import { Icon } from "@/components/icon";
import { EditorActionBar } from "@/components/editor-action-bar";

const SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];
const ASPECTS = Object.keys(ASPECT_FIELDS) as Aspect[];

export interface ItemDraft {
  id: string;
  aspect: Aspect;
  fields: Record<string, string>;
  cefrLevel: string;
  skill: Skill;
}

let itemSequence = 0;

function nextItemId(): string {
  itemSequence += 1;
  return `lesson-item-draft-${itemSequence}`;
}

export interface LessonBuilderInitial {
  id: string;
  title: string;
  description: string;
  objective: string;
  cefrLevel: string;
  skills: Skill[];
  items: ItemDraft[];
  resources: { url: string; title: string }[];
  status: string;
  hasPublishedVersion?: boolean;
}

export function LessonBuilder({ initial }: { initial?: LessonBuilderInitial }) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [objective, setObjective] = useState(initial?.objective ?? "");
  const [cefrLevel, setCefrLevel] = useState(initial?.cefrLevel ?? "B1");
  const [skills, setSkills] = useState<Skill[]>(initial?.skills ?? ["Reading", "Listening"]);
  const [aspect, setAspect] = useState<Aspect>("Vocabulary");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [items, setItems] = useState<ItemDraft[]>(initial?.items ?? []);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [resources, setResources] = useState<{ url: string; title: string }[]>(initial?.resources ?? []);
  const [resourceUrl, setResourceUrl] = useState("");
  const [topic, setTopic] = useState("");
  const [pending, setPending] = useState(false);
  const [aiPending, setAiPending] = useState(false);
  const [aiConfirmOpen, setAiConfirmOpen] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const editingPublishedVersion = initial?.hasPublishedVersion ?? initial?.status === "published";
  const [previewOpen, setPreviewOpen] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<TeacherPrepSuggestion | null>(null);
  const [aiUndo, setAiUndo] = useState<{ title: string; objective: string; items: ItemDraft[] } | null>(null);
  const [, startTransition] = useTransition();

  const fields = ASPECT_FIELDS[aspect];

  function addItem() {
    const missing = fields.find((f) => f.req && !(fieldValues[f.id] ?? "").trim());
    if (missing) {
      setResult({ ok: false, msg: `"${missing.label}" is required for ${aspect}.` });
      return;
    }
    const cleaned: Record<string, string> = {};
    for (const f of fields) cleaned[f.id] = (fieldValues[f.id] ?? "").trim();
    setItems((prev) => {
      if (editingItemId) {
        return prev.map((item) => item.id === editingItemId ? { ...item, aspect, fields: cleaned } : item);
      }
      return [...prev, { id: nextItemId(), aspect, fields: cleaned, cefrLevel, skill: skills[0] ?? "Reading" }];
    });
    setEditingItemId(null);
    setFieldValues({});
    setResult(null);
  }

  function requestAiSuggestion() {
    if (topic.trim().length < 3) return;
    if (title.trim() || items.length > 0) {
      setAiConfirmOpen(true);
      return;
    }
    runAiSuggestion();
  }

  function runAiSuggestion() {
    setAiPending(true);
    setResult(null);
    startTransition(async () => {
      try {
        const suggestion: TeacherPrepSuggestion = await aiSuggestAction(topic);
        setAiSuggestion(suggestion);
        setResult({ ok: true, msg: "Suggestion ready — review it before applying." });
      } catch {
        setResult({ ok: false, msg: "Couldn't get a suggestion right now — try again in a moment." });
      } finally {
        setAiPending(false);
      }
    });
  }

  function applyAiSuggestion() {
    if (!aiSuggestion) return;
    setAiUndo({ title, objective, items });
    setTitle(aiSuggestion.title);
    setObjective(aiSuggestion.objective);
    setItems(aiSuggestion.items.map((item: NewLearningItemInput) => ({ id: nextItemId(), ...item, fields: item.fields })));
    setAiSuggestion(null);
    setResult({ ok: true, msg: "Suggestion applied. Review and edit everything before publishing." });
  }

  function undoAiSuggestion() {
    if (!aiUndo) return;
    setTitle(aiUndo.title);
    setObjective(aiUndo.objective);
    setItems(aiUndo.items);
    setAiUndo(null);
    setResult({ ok: true, msg: "Suggestion undone." });
  }

  function saveLesson(publish: boolean) {
    setPending(true);
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("title", title);
        fd.set("description", description);
        fd.set("objective", objective);
        fd.set("cefrLevel", cefrLevel);
        fd.set("skills", JSON.stringify(skills));
        fd.set("items", JSON.stringify(items));
        fd.set("resources", JSON.stringify(resources));
        fd.set("publish", String(publish));
        if (initial) fd.set("lessonId", initial.id);
        const res = initial ? await updateLessonAction(fd) : await createLessonAction(fd);
        if (res.ok) {
          setResult({
            ok: true,
            msg: res.published
              ? "Lesson version published. Create an assignment when you are ready."
              : "Draft saved — reopen it from Lessons whenever you are ready.",
          });
        } else {
          setResult({ ok: false, msg: res.error });
        }
      } catch {
        setResult({ ok: false, msg: "Could not save the lesson. Check your connection and try again." });
      } finally {
        setPending(false);
      }
    });
  }

  function moveItem(index: number, direction: -1 | 1) {
    setItems((previous) => {
      const target = index + direction;
      if (target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      const current = next[index];
      const replacement = next[target];
      if (!current || !replacement) return previous;
      next[index] = replacement;
      next[target] = current;
      return next;
    });
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-headline-md">{initial ? "Edit lesson" : "Lesson Builder"}</h1>
        <p className="text-body-sm text-on-surface-variant">
          {initial
            ? "Update the lesson details, items, and resources, then save your changes."
            : "Compose a lesson, publish a sealed version, then choose its recipients in Assignments."}
        </p>
      </header>

      {/* AI assistant */}
      <GlassCard className="border-l-4 border-l-tertiary p-6">
        <div className="mb-2 flex items-center gap-2">
          <Icon name="autoAwesome" className="h-6 w-6 text-tertiary" />
          <h2 className="text-title-sm">AI lesson-prep assistant</h2>
          <span className="rounded-full bg-tertiary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-tertiary">optional</span>
        </div>
        <div className="flex gap-2">
          <Input
            aria-label="AI lesson topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. climate change, job interviews, travel…"
          />
          <Button variant="soft" onClick={requestAiSuggestion} disabled={aiPending || topic.trim().length < 3}>
            {aiPending ? "Thinking…" : "Suggest content"}
          </Button>
        </div>
        <p className="mt-2 text-body-sm text-on-surface-variant">
          Works with AI or a built-in starter bank — you review everything before saving.
        </p>
      </GlassCard>

      {aiSuggestion ? (
        <GlassCard className="border-l-4 border-l-tertiary p-6">
          <h2 className="text-title-sm">Review AI suggestion</h2>
          <p className="mt-2 font-semibold">{aiSuggestion.title}</p>
          <p className="mt-1 text-body-sm text-on-surface-variant">{aiSuggestion.objective}</p>
          <p className="mt-2 text-body-sm text-on-surface-variant">{aiSuggestion.items.length} suggested items</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" onClick={applyAiSuggestion}>Apply suggestion</Button>
            <Button type="button" variant="ghost" onClick={() => setAiSuggestion(null)}>Dismiss</Button>
          </div>
        </GlassCard>
      ) : null}

      {aiUndo ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-tertiary/10 p-4 text-body-sm">
          <span>AI suggestion applied. Review every field before saving.</span>
          <Button type="button" variant="ghost" onClick={undoAiSuggestion}>Undo suggestion</Button>
        </div>
      ) : null}

      {/* Details */}
      <GlassCard className="flex flex-col gap-4 p-6">
        <h2 className="text-title-sm">Details</h2>
        <div>
          <Label htmlFor="lesson-title">Lesson title</Label>
          <Input id="lesson-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. The Cashless Future" />
        </div>
        <div>
          <Label htmlFor="lesson-description">Short description</Label>
          <Input id="lesson-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Shown on the student's lesson card" />
        </div>
        <div>
          <Label htmlFor="lesson-objective">Learning objective</Label>
          <Input id="lesson-objective" value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="What students will be able to do" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="lesson-level">CEFR level</Label>
            <Select id="lesson-level" value={cefrLevel} onChange={(e) => setCefrLevel(e.target.value)}>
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
              <Label htmlFor={`lesson-item-${f.id}`}>
                {f.label}
                {!f.req && <span className="font-normal normal-case tracking-normal opacity-60"> (optional)</span>}
              </Label>
              {f.type === "select" ? (
                <Select id={`lesson-item-${f.id}`} value={fieldValues[f.id] ?? ""} onChange={(e) => setFieldValues((v) => ({ ...v, [f.id]: e.target.value }))}>
                  <option value="">—</option>
                  {f.options?.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </Select>
              ) : f.type === "textarea" ? (
                <Textarea id={`lesson-item-${f.id}`} rows={2} value={fieldValues[f.id] ?? ""} onChange={(e) => setFieldValues((v) => ({ ...v, [f.id]: e.target.value }))} placeholder={f.ph} />
              ) : f.type === "audio" ? (
                <div className="flex gap-2">
                  <Input id={`lesson-item-${f.id}`} value={fieldValues[f.id] ?? ""} onChange={(e) => setFieldValues((v) => ({ ...v, [f.id]: e.target.value }))} placeholder={f.ph} />
                  <Button variant="soft" type="button">
                    <Icon name="play" className="h-[18px] w-[18px]" /> Preview
                  </Button>
                </div>
              ) : (
                <Input id={`lesson-item-${f.id}`} value={fieldValues[f.id] ?? ""} onChange={(e) => setFieldValues((v) => ({ ...v, [f.id]: e.target.value }))} placeholder={f.ph} />
              )}
            </div>
          ))}
          <p className="text-label-caps text-on-surface-variant/70">{ASPECT_HINTS[aspect]}</p>
          <div>
            <Button variant="soft" onClick={addItem} type="button">
              <Icon name="add" className="h-[18px] w-[18px]" /> {editingItemId ? "Update item" : `Add ${aspect.toLowerCase()} item`}
            </Button>
          </div>
        </div>

        {items.length > 0 && (
          <ul className="flex flex-col divide-y divide-outline-variant/20">
            {items.map((item, i) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.fields.f1 ?? item.aspect}</p>
                  <p className="text-body-sm text-on-surface-variant">{item.aspect} · {item.cefrLevel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAspect(item.aspect);
                    setFieldValues(item.fields);
                    setEditingItemId(item.id);
                  }}
                  className="rounded-lg px-2 py-1 text-body-sm font-semibold text-primary hover:bg-primary-container/10"
                  aria-label={`Edit item ${i + 1}`}
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setItems((previous) => {
                    const next = [...previous];
                    next.splice(i + 1, 0, { ...item, id: nextItemId(), fields: { ...item.fields } });
                    return next;
                  })}
                  className="rounded-lg px-2 py-1 text-body-sm font-semibold text-primary hover:bg-primary-container/10"
                  aria-label={`Duplicate item ${i + 1}`}
                >
                  Duplicate
                </button>
                <button type="button" onClick={() => moveItem(i, -1)} disabled={i === 0} className="rounded-lg px-2 py-1 text-on-surface-variant disabled:opacity-30" aria-label={`Move item ${i + 1} up`}>↑</button>
                <button type="button" onClick={() => moveItem(i, 1)} disabled={i === items.length - 1} className="rounded-lg px-2 py-1 text-on-surface-variant disabled:opacity-30" aria-label={`Move item ${i + 1} down`}>↓</button>
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}
                  className="text-on-surface-variant hover:text-error"
                  aria-label={`Remove item ${i + 1}`}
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
            aria-label="Resource URL"
            value={resourceUrl}
            onChange={(e) => setResourceUrl(e.target.value)}
            placeholder="Paste a link (YouTube, article…) and press Add"
          />
          <Button
            variant="soft"
            type="button"
            onClick={() => {
              if (resourceUrl.trim()) {
                try {
                  const parsed = new URL(resourceUrl.trim());
                  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("unsupported");
                } catch {
                  setResult({ ok: false, msg: "Enter a valid http or https resource link." });
                  return;
                }
                setResources((prev) => [...prev, { url: resourceUrl.trim(), title: resourceUrl.trim().slice(0, 48) }]);
                setResourceUrl("");
                setResult(null);
              }
            }}
          >
            Add
          </Button>
        </div>
        {resources.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {resources.map((r, i) => (
              <li key={`${r.url}-${i}`} className="grid gap-2 rounded-xl bg-surface-container-lowest/60 px-4 py-3 text-body-sm sm:grid-cols-[auto_1fr_1fr_auto] sm:items-center">
                <Icon name="link" className="h-5 w-5 shrink-0 text-tertiary" />
                <Input
                  aria-label={`Resource ${i + 1} title`}
                  value={r.title}
                  onChange={(event) => setResources((previous) => previous.map((resource, index) => index === i ? { ...resource, title: event.target.value } : resource))}
                />
                <Input
                  aria-label={`Resource ${i + 1} URL`}
                  value={r.url}
                  onChange={(event) => setResources((previous) => previous.map((resource, index) => index === i ? { ...resource, url: event.target.value } : resource))}
                />
                <button type="button" className="text-on-surface-variant hover:text-error" aria-label={`Remove resource ${i + 1}`} onClick={() => setResources((p) => p.filter((_, j) => j !== i))}>✕</button>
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

      {previewOpen ? (
        <section role="region" aria-label="Lesson preview">
        <GlassCard className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Learner preview</p>
              <h2 className="mt-2 text-title-sm">Preview: {title.trim() || "Untitled lesson"}</h2>
            </div>
            <Button type="button" variant="ghost" onClick={() => setPreviewOpen(false)}>Close preview</Button>
          </div>
          <p className="mt-3 text-body-sm text-on-surface-variant">{description || "No description yet."}</p>
          <p className="mt-3 font-semibold">{objective || "No learning objective yet."}</p>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-body-sm">
            {items.map((item) => <li key={item.id}>{item.fields.f1 ?? item.aspect}</li>)}
          </ol>
        </GlassCard>
        </section>
      ) : null}

      <EditorActionBar
        pending={pending}
        disabled={items.length === 0}
        onPreview={() => setPreviewOpen(true)}
        onSaveDraft={() => saveLesson(false)}
        onPublish={() => saveLesson(true)}
        publishLabel={editingPublishedVersion ? "Publish new version" : "Publish lesson"}
      />

      <ConfirmationDialog
        open={aiConfirmOpen}
        title="Replace current lesson content?"
        description="The suggestion will be shown for review before it changes your lesson. You can undo it after applying."
        confirmLabel="Replace content"
        onCancel={() => setAiConfirmOpen(false)}
        onConfirm={() => {
          setAiConfirmOpen(false);
          runAiSuggestion();
        }}
      />

      {result?.ok && (
        <p className="text-body-sm text-on-surface-variant">
          <Link href="/teach/lessons" className="text-primary hover:underline">Back to lessons →</Link>
        </p>
      )}
    </div>
  );
}
