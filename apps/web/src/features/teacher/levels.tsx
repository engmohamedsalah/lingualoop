"use client";

import { useState, useTransition } from "react";
import { Button, GlassCard, Input, Label, Toggle } from "@lingualoop/ui";
import type { LevelScheme, Skill } from "@lingualoop/types";
import { createLevelSchemeAction, setDefaultSchemeAction } from "./actions";

const SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

export function LevelSchemes({ schemes, activeId }: { schemes: LevelScheme[]; activeId: string | null }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [levels, setLevels] = useState<string[]>(["", ""]);
  const [perSkill, setPerSkill] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [_, startTransition] = useTransition();

  function save() {
    const clean = levels.map((l) => l.trim()).filter(Boolean);
    if (!name.trim() || clean.length < 2) return setResult("Give the scheme a name and at least two levels.");
    setPending(true);
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("name", name);
        fd.set("levels", JSON.stringify(clean));
        fd.set("perSkill", String(perSkill));
        fd.set("levelsBySkill", JSON.stringify({}));
        const res = await createLevelSchemeAction(fd);
        if (res.ok) {
          setResult(`Scheme "${name}" created.`);
          setOpen(false);
          setName("");
          setLevels(["", ""]);
        } else {
          setResult(res.error ?? "Failed.");
        }
      } catch {
        setResult("Something went wrong — try again.");
      } finally {
        setPending(false);
      }
    });
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-headline-md">Level Schemes</h1>
          <p className="text-body-sm text-on-surface-variant">
            Define how your students' levels are labelled — CEFR, Beginner–Fluent, A/B/C, or your own.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <span className="material-symbols-outlined text-[18px]">add</span> New scheme
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        {schemes.map((scheme) => {
          const list = scheme.levels;
          const isActive = scheme.id === activeId;
          return (
            <GlassCard key={scheme.id} className={`flex flex-col gap-4 p-6 ${isActive ? "border-t-4 border-t-primary" : ""}`}>
              <div className="flex items-center justify-between">
                <h2 className="text-title-sm">{scheme.name}</h2>
                {isActive && (
                  <span className="rounded-full bg-primary-container/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-primary">In use</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {list.map((l) => (
                  <span key={l} className="rounded-full border border-outline-variant px-3 py-1.5 text-body-sm font-semibold text-on-surface-variant">
                    {l}
                  </span>
                ))}
              </div>
              <p className="text-body-sm text-on-surface-variant">
                {scheme.perSkill ? "Different levels per skill." : "Same levels for all skills."}
              </p>
              {!isActive && (
                <Button
                  variant="soft"
                  className="mt-auto"
                  onClick={() =>
                    startTransition(async () => {
                      const res = await setDefaultSchemeAction(scheme.id);
                      if (res.ok) {
                        setResult(`"${scheme.name}" is now the active scheme.`);
                        window.location.reload();
                      } else {
                        setResult(res.error ?? "Failed to activate scheme.");
                      }
                    })
                  }
                >
                  Make active
                </Button>
              )}
            </GlassCard>
          );
        })}
      </div>

      {result && <p className="rounded-xl bg-tertiary/10 px-4 py-3 text-body-sm font-semibold text-tertiary">{result}</p>}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-6 backdrop-blur-sm">
          <GlassCard className="w-full max-w-md p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-title-sm">New scheme</h2>
              <button onClick={() => setOpen(false)} className="text-on-surface-variant hover:text-error">✕</button>
            </div>
            <div className="flex flex-col gap-4">
              <div>
                <Label>Scheme name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. My Academy" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-body-sm font-semibold">Different levels per skill</span>
                <Toggle checked={perSkill} onChange={setPerSkill} label="Per-skill levels" />
              </div>
              <div>
                <Label>Levels (lowest → highest)</Label>
                <div className="flex flex-col gap-2">
                  {levels.map((l, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-on-surface-variant/40">drag_indicator</span>
                      <Input value={l} onChange={(e) => setLevels((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Level ${i + 1} label`} />
                      <button onClick={() => setLevels((prev) => prev.filter((_, j) => j !== i))} className="text-on-surface-variant hover:text-error">✕</button>
                    </div>
                  ))}
                </div>
                <Button variant="ghost" className="mt-2 !py-1.5" onClick={() => setLevels((prev) => [...prev, ""])}>
                  <span className="material-symbols-outlined text-[16px]">add</span> Add level
                </Button>
              </div>
              {perSkill && (
                <p className="rounded-xl bg-surface-container-low px-4 py-3 text-body-sm text-on-surface-variant">
                  Per-skill level lists are defined after creation (Reading, Writing, Listening, Speaking).
                </p>
              )}
              <Button onClick={save} disabled={pending}>
                {pending ? "Saving…" : "Save scheme"}
              </Button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
