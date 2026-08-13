"use client";

import { useState, useTransition } from "react";
import { Button, Chip, GlassCard, Input, Label, Select } from "@lingualoop/ui";
import { ASPECT_FIELDS, ASPECT_HINTS, CEFR_LEVELS } from "@lingualoop/types";
import type { Aspect, ItemBankItemDto, Skill } from "@lingualoop/types";
import { deleteItemBankAction, saveItemBankAction, sendItemsToLessonAction } from "./actions";

const ASPECTS = Object.keys(ASPECT_FIELDS) as Aspect[];
const SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

export function ItemLibrary({ initialItems, lessons }: { initialItems: ItemBankItemDto[]; lessons: Array<{ id: string; title: string }> }) {
  const [items, setItems] = useState(initialItems);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [aspect, setAspect] = useState<Aspect>("Vocabulary");
  const [values, setValues] = useState<Record<string, string>>({});
  const [skill, setSkill] = useState<Skill>("Reading");
  const [cefrLevel, setCefrLevel] = useState("B1");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [lessonId, setLessonId] = useState(lessons[0]?.id ?? "");
  const [filter, setFilter] = useState<string>("all");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [_, startTransition] = useTransition();

  const fields = ASPECT_FIELDS[aspect];

  function resetComposer() {
    setEditingId(null);
    setValues({});
    setAspect("Vocabulary");
    setSkill("Reading");
    setCefrLevel("B1");
  }

  function startEdit(item: ItemBankItemDto) {
    setEditingId(item.id);
    setAspect(item.aspect);
    setValues(item.fields);
    setSkill(item.skill);
    setCefrLevel(item.cefrLevel);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function saveItem() {
    const missing = fields.find((f) => f.req && !(values[f.id] ?? "").trim());
    if (missing) return setResult({ ok: false, msg: `"${missing.label}" is required for ${aspect}.` });
    setPending(true);
    startTransition(async () => {
      try {
        const fd = new FormData();
        if (editingId) fd.set("id", editingId);
        fd.set("aspect", aspect);
        fd.set("cefrLevel", cefrLevel);
        fd.set("skill", skill);
        fd.set("fields", JSON.stringify(values));
        const res = await saveItemBankAction(fd);
        if (res.ok) {
          const now = new Date().toISOString();
          const entry: ItemBankItemDto = {
            id: res.id ?? editingId ?? `local-${Date.now()}`,
            aspect,
            fields: values,
            cefrLevel,
            skill,
            archived: false,
            createdAt: now,
            updatedAt: now,
          };
          setItems((prev) => (editingId ? prev.map((i) => (i.id === editingId ? entry : i)) : [entry, ...prev]));
          setResult({ ok: true, msg: editingId ? "Item updated." : "Item saved to your library." });
          resetComposer();
        } else {
          setResult({ ok: false, msg: res.error ?? "Failed to save." });
        }
      } catch {
        setResult({ ok: false, msg: "Something went wrong — try again." });
      } finally {
        setPending(false);
      }
    });
  }

  function removeItem(id: string) {
    startTransition(async () => {
      const res = await deleteItemBankAction(id);
      if (res.ok) {
        setItems((prev) => prev.filter((i) => i.id !== id));
        setSelected((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setResult({ ok: true, msg: "Item deleted." });
      } else {
        setResult({ ok: false, msg: res.error ?? "Failed to delete." });
      }
    });
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function sendSelected() {
    if (selected.size === 0) return setResult({ ok: false, msg: "Select items to send." });
    if (lessons.length === 0) return setResult({ ok: false, msg: "Create a lesson first — there's nowhere to send items yet." });
    setPending(true);
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("lessonId", lessonId);
        fd.set("ids", JSON.stringify([...selected]));
        const res = await sendItemsToLessonAction(fd);
        if (res.ok) {
          setResult({ ok: true, msg: `Sent ${selected.size} item(s) to the lesson — they're kept in your library too.` });
          setSelected(new Set());
        } else {
          setResult({ ok: false, msg: res.error ?? "Failed to send." });
        }
      } catch {
        setResult({ ok: false, msg: "Something went wrong — try again." });
      } finally {
        setPending(false);
      }
    });
  }

  const visible = items.filter((i) => filter === "all" || i.aspect === filter);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Item Library</h1>
        <p className="text-body-sm text-on-surface-variant">
          Your reusable teaching items — create once, keep them, edit anytime and send to any lesson.
        </p>
      </header>

      {/* Composer (create / edit) */}
      <GlassCard className="flex flex-col gap-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-title-sm">{editingId ? "Edit item" : "Add a new item"}</h2>
          {editingId && (
            <button onClick={resetComposer} className="text-label-caps font-semibold text-primary hover:underline">
              Cancel edit
            </button>
          )}
        </div>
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

        <div className="grid gap-4 sm:grid-cols-2">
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
        </div>

        <div>
          <Button onClick={saveItem} disabled={pending}>
            <span className="material-symbols-outlined text-[18px]">{editingId ? "save" : "library_add"}</span>
            {pending ? "Saving…" : editingId ? "Save changes" : "Add to library"}
          </Button>
        </div>
      </GlassCard>

      {/* Library list */}
      <GlassCard className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-title-sm">My items ({items.length})</h2>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={filter === "all"} onClick={() => setFilter("all")}>All</Chip>
            {ASPECTS.map((a) => (
              <Chip key={a} active={filter === a} onClick={() => setFilter(a)}>{a}</Chip>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="rounded-xl bg-surface-container-low px-4 py-6 text-center text-body-sm text-on-surface-variant">
            Nothing here yet — add your first item above. Items stay saved so you can reuse them in any lesson.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-outline-variant/20">
            {visible.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <input
                  type="checkbox"
                  checked={selected.has(item.id)}
                  onChange={() => toggleSelect(item.id)}
                  className="h-4 w-4 accent-[#ab3500]"
                  aria-label={`Select ${item.fields.f1 ?? item.aspect}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.fields.f1 ?? item.aspect}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {item.aspect} · {item.cefrLevel} · {item.skill}
                    {item.fields.f2 ? ` · ${item.fields.f2}` : ""}
                  </p>
                </div>
                <button onClick={() => startEdit(item)} className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-high hover:text-primary" title="Edit" aria-label={`Edit ${item.fields.f1 ?? item.aspect}`}>
                  <span className="material-symbols-outlined text-[18px]">edit</span>
                </button>
                <button onClick={() => removeItem(item.id)} className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-high hover:text-error" title="Delete" aria-label={`Delete ${item.fields.f1 ?? item.aspect}`}>
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Send bar */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-container-low/60 p-4">
          <Select className="!w-64" value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </Select>
          <Button onClick={sendSelected} disabled={pending || selected.size === 0 || lessons.length === 0}>
            <span className="material-symbols-outlined text-[18px]">send</span>
            Send {selected.size || ""} to lesson
          </Button>
          <p className="text-body-sm text-on-surface-variant">
            {lessons.length === 0
              ? "Create a lesson first — items are sent into lessons."
              : "Items stay in your library after sending — edit and re-send anytime."}
          </p>
        </div>
      </GlassCard>

      {result && (
        <p className={`rounded-xl px-4 py-3 text-body-sm font-semibold ${result.ok ? "bg-tertiary/10 text-tertiary" : "bg-error-container/30 text-error"}`}>
          {result.msg}
        </p>
      )}
    </div>
  );
}
