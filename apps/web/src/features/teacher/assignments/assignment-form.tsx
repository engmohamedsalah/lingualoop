"use client";

import { useState, useTransition } from "react";
import { Button, GlassCard, Input, Label, Select } from "@lingualoop/ui";
import { createAssignmentAction } from "./actions";

export interface AssignmentContentOption {
  kind: "lesson" | "test";
  rootId: string;
  versionId: string;
  label: string;
}

export function AssignmentForm({
  content,
  learners,
  preferred,
}: {
  content: AssignmentContentOption[];
  learners: Array<{ id: string; name: string; email: string }>;
  preferred?: { kind: "lesson" | "test"; rootId: string };
}) {
  const preferredContent = content.find((option) => option.kind === preferred?.kind && option.rootId === preferred.rootId);
  const initialContent = preferredContent ?? content[0];
  const [selectedContent, setSelectedContent] = useState(initialContent ? `${initialContent.kind}:${initialContent.versionId}` : "");
  const [targetKind, setTargetKind] = useState<"class" | "learners">("class");
  const [learnerIds, setLearnerIds] = useState<string[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID().replaceAll("-", "_"));
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [kind, versionId] = selectedContent.split(":", 2) as ["lesson" | "test", string];

  function submit(formData: FormData) {
    formData.set("kind", kind);
    formData.set("versionId", versionId ?? "");
    formData.set("targetKind", targetKind);
    formData.set("learnerIds", JSON.stringify(learnerIds));
    formData.set("idempotencyKey", idempotencyKey);
    setResult(null);
    startTransition(async () => {
      try {
        const response = await createAssignmentAction(formData);
        setResult(response);
        if (response.ok) setIdempotencyKey(crypto.randomUUID().replaceAll("-", "_"));
      } catch {
        setResult({ ok: false, message: "The assignment could not be created. Try again." });
      }
    });
  }

  return (
    <GlassCard className="p-6">
      <h2 className="text-title-sm">Create assignment</h2>
      <p className="mt-1 text-body-sm text-on-surface-variant">Choose a sealed published version and its exact recipients.</p>
      {content.length === 0 ? (
        <p className="mt-4 rounded-xl bg-amber-50 p-4 text-body-sm text-amber-800">Publish a lesson or test before assigning it.</p>
      ) : (
        <form action={submit} className="mt-5 grid gap-4">
          <div>
            <Label htmlFor="assignment-content">Published content</Label>
            <Select id="assignment-content" value={selectedContent} onChange={(event) => setSelectedContent(event.target.value)}>
              {content.map((option) => (
                <option key={`${option.kind}:${option.versionId}`} value={`${option.kind}:${option.versionId}`}>{option.label}</option>
              ))}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="assignment-target">Recipients</Label>
              <Select id="assignment-target" value={targetKind} onChange={(event) => setTargetKind(event.target.value as "class" | "learners")}>
                <option value="class">All active students</option>
                <option value="learners">Selected students</option>
              </Select>
            </div>
            {kind === "test" ? (
              <div>
                <Label htmlFor="attemptsAllowed">Attempts allowed</Label>
                <Input id="attemptsAllowed" name="attemptsAllowed" type="number" min={1} max={10} defaultValue={1} />
              </div>
            ) : <input type="hidden" name="attemptsAllowed" value="1" />}
          </div>
          {targetKind === "learners" ? (
            <fieldset className="rounded-xl border border-outline-variant/40 p-4">
              <legend className="px-1 text-label-caps font-semibold text-on-surface-variant">Select students</legend>
              <div className="grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2">
                {learners.map((learner) => (
                  <label key={learner.id} className="flex items-start gap-2 rounded-lg p-2 hover:bg-surface-container-low">
                    <input
                      type="checkbox"
                      checked={learnerIds.includes(learner.id)}
                      onChange={(event) => setLearnerIds((current) => event.target.checked
                        ? [...current, learner.id]
                        : current.filter((id) => id !== learner.id))}
                    />
                    <span className="min-w-0 text-body-sm"><strong>{learner.name}</strong><br /><span className="text-on-surface-variant">{learner.email}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="availableAt">Available from (optional)</Label>
              <Input id="availableAt" name="availableAt" type="datetime-local" />
            </div>
            <div>
              <Label htmlFor="dueAt">Due date (optional)</Label>
              <Input id="dueAt" name="dueAt" type="datetime-local" />
            </div>
          </div>
          <Button type="submit" disabled={pending}>{pending ? "Assigning…" : "Create assignment"}</Button>
          {result ? <p role="status" className={`text-body-sm ${result.ok ? "text-tertiary" : "text-error"}`}>{result.message}</p> : null}
        </form>
      )}
    </GlassCard>
  );
}
