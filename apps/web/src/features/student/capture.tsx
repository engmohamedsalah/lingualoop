"use client";

import { useState, useTransition } from "react";
import { Button, GlassCard, SkillBadge, Textarea } from "@lingualoop/ui";
import type { NewLearningItemInput } from "@lingualoop/types";
import { parseNotesAction, saveParsedItemsAction, type ParseNotesResult } from "@/features/student/actions";
import { Icon } from "@/components/icon";

export function SessionCapture() {
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState<ParseNotesResult | null>(null);
  const [drafts, setDrafts] = useState<NewLearningItemInput[]>([]);
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  function run() {
    setError(null);
    setPending(true);
    startTransition(async () => {
      try {
        const res = await parseNotesAction(notes);
        if (res.ok) {
          setPreview(res);
          setDrafts(res.items);
        } else {
          setError(res.error);
        }
      } catch {
        setError("Something went wrong — try again in a moment.");
      } finally {
        setPending(false);
      }
    });
  }

  function removeDraft(idx: number) {
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
  }

  function saveAll() {
    if (drafts.length === 0) return;
    setSaving(true);
    setError(null);
    startTransition(async () => {
      try {
        const res = await saveParsedItemsAction(JSON.stringify(drafts));
        if (res.ok) {
          setDone(res.saved);
          setPreview(null);
          setDrafts([]);
          setNotes("");
        } else {
          setError(res.error);
        }
      } catch {
        setError("Couldn't save — try again.");
      } finally {
        setSaving(false);
      }
    });
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Add Session</h1>
        <p className="text-body-sm text-on-surface-variant">
          Paste your lesson notes — LinguaLoop structures them into items to study (AI-powered, with basic extraction when offline).
        </p>
      </header>

      <GlassCard className="p-6">
        <label className="mb-1 block text-label-caps font-semibold text-on-surface-variant" htmlFor="session-notes">
          YOUR NOTES
        </label>
        <Textarea
          id="session-notes"
          rows={8}
          value={notes}
          disabled={pending}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={'e.g. We studied present perfect: "I have lived here since 2010". Key words: mitigation, emissions, sustainable…'}
        />
        <div className="mt-4 flex items-center justify-between">
          <p className="text-body-sm text-on-surface-variant">{notes.length} characters</p>
          <Button onClick={run} disabled={pending || notes.trim().length < 10}>
            <Icon name="autoAwesome" className="h-[18px] w-[18px]" />
            {pending ? "Structuring…" : "Build items"}
          </Button>
        </div>
        {error && (
          <p className="mt-3 rounded-xl bg-error-container/30 px-4 py-3 text-body-sm font-semibold text-error" role="alert">
            {error}
          </p>
        )}
      </GlassCard>

      {preview && (
        <GlassCard className="p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-title-sm">Review extracted items</h2>
            <span className="rounded-full bg-tertiary/10 px-3 py-1 text-[11px] font-bold text-tertiary">
              {preview.ok ? (preview.used === "llm" ? "AI-powered" : "Basic extraction") : ""} · nothing saved yet
            </span>
          </div>
          <ul className="flex flex-col divide-y divide-outline-variant/20">
            {drafts.map((item, i) => (
              <li key={i} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.fields.f1 ?? item.aspect}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {item.aspect} · {item.cefrLevel}
                    {item.fields.f2 ? ` · ${item.fields.f2}` : ""}
                  </p>
                </div>
                <SkillBadge skill={item.skill} />
                <button
                  onClick={() => removeDraft(i)}
                  aria-label={`Remove ${item.fields.f1 ?? item.aspect}`}
                  className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-high hover:text-error"
                >
                  <Icon name="delete" className="h-[18px] w-[18px]" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-body-sm text-on-surface-variant">Remove anything you don&apos;t want — then save.</p>
            <Button onClick={saveAll} disabled={saving || drafts.length === 0}>
              {saving ? "Saving…" : `Save ${drafts.length} item${drafts.length === 1 ? "" : "s"} to my review queue`}
            </Button>
          </div>
        </GlassCard>
      )}

      {done !== null && (
        <p className="rounded-xl bg-tertiary/10 px-4 py-3 text-body-sm font-semibold text-tertiary" role="status">
          {done} item{done === 1 ? "" : "s"} saved to your review queue — keep practicing!
        </p>
      )}
    </div>
  );
}
