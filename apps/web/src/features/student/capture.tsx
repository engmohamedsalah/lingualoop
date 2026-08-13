"use client";

import { useState, useTransition } from "react";
import { Button, GlassCard, SkillBadge, Textarea } from "@lingualoop/ui";
import { parseNotesAction, type ParseNotesResult } from "@/features/student/actions";

export function SessionCapture() {
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<ParseNotesResult | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const res = await parseNotesAction(notes);
      setResult(res);
    });
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Add Session</h1>
        <p className="text-body-sm text-on-surface-variant">
          Paste your lesson notes — the AI structures them into items to study. Works even without an API key (rule-based mode).
        </p>
      </header>

      <GlassCard className="p-6">
        <label className="mb-1 block text-label-caps font-semibold text-on-surface-variant">YOUR NOTES</label>
        <Textarea
          rows={8}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={'e.g. We studied present perfect: "I have lived here since 2010". Key words: mitigation, emissions, sustainable…'}
        />
        <div className="mt-4 flex items-center justify-between">
          <p className="text-body-sm text-on-surface-variant">{notes.length} characters</p>
          <Button onClick={run} disabled={pending || notes.trim().length < 10}>
            <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
            {pending ? "Structuring…" : "Build items with AI"}
          </Button>
        </div>
      </GlassCard>

      {result && (
        <GlassCard className="p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-title-sm">Extracted items</h2>
            {result.ok ? (
              <span className="rounded-full bg-tertiary/10 px-3 py-1 text-[11px] font-bold text-tertiary">
                {result.used === "llm" ? "AI-powered" : "Fallback mode (no API key)"} · {result.saved} saved
              </span>
            ) : (
              <span className="text-body-sm text-error">{result.error}</span>
            )}
          </div>
          {result.ok && (
            <ul className="flex flex-col divide-y divide-outline-variant/20">
              {result.items.map((item, i) => (
                <li key={i} className="flex items-center gap-3 py-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{item.fields.f1 ?? item.aspect}</p>
                    <p className="text-body-sm text-on-surface-variant">
                      {item.aspect} · {item.cefrLevel}
                    </p>
                  </div>
                  <SkillBadge skill={item.skill} />
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      )}
    </div>
  );
}
