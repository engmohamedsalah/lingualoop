"use client";

import { useState, useTransition } from "react";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { ConfirmationDialog } from "@/components/confirmation-dialog";
import { cancelAssignmentAction, updateAssignmentWindowAction } from "./actions";

interface AssignmentRowProps {
  assignment: {
    id: string;
    kind: "lesson" | "test";
    title: string;
    version: number;
    status: string;
    recipients: number;
    availableAt: string | null;
    dueAt: string | null;
  };
}

export function AssignmentRow({ assignment }: AssignmentRowProps) {
  const [editing, setEditing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function update(formData: FormData) {
    formData.set("kind", assignment.kind);
    formData.set("assignmentId", assignment.id);
    startTransition(async () => {
      try {
        const result = await updateAssignmentWindowAction(formData);
        setMessage(result.message);
        if (result.ok) setEditing(false);
      } catch {
        setMessage("Could not update the assignment. Try again.");
      }
    });
  }

  function cancel() {
    const formData = new FormData();
    formData.set("kind", assignment.kind);
    formData.set("assignmentId", assignment.id);
    startTransition(async () => {
      try {
        const result = await cancelAssignmentAction(formData);
        setMessage(result.message);
        if (result.ok) setConfirmCancel(false);
      } catch {
        setMessage("Could not cancel the assignment. Try again.");
      }
    });
  }

  return (
    <>
      <GlassCard className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-semibold">{assignment.title}</p>
            <p className="text-body-sm text-on-surface-variant">
              {assignment.kind === "lesson" ? "Lesson" : "Test"} v{assignment.version} · {assignment.recipients} recipients
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {assignment.status === "assigned" ? (
              <>
                <button type="button" onClick={() => setEditing((value) => !value)} className="rounded-lg px-3 py-1.5 text-body-sm font-semibold text-primary hover:bg-primary-container/10">Edit dates</button>
                <button type="button" onClick={() => setConfirmCancel(true)} className="rounded-lg px-3 py-1.5 text-body-sm font-semibold text-error hover:bg-error-container/20">Cancel</button>
              </>
            ) : null}
            <span className="rounded-full bg-surface-container px-2.5 py-1 text-xs font-bold uppercase text-on-surface-variant">{assignment.status}</span>
          </div>
        </div>
        {editing ? (
          <form action={update} className="mt-4 grid gap-3 rounded-xl bg-surface-container-lowest/70 p-4 sm:grid-cols-2">
            <div>
              <Label htmlFor={`available-${assignment.id}`}>Available from</Label>
              <Input id={`available-${assignment.id}`} name="availableAt" type="datetime-local" defaultValue={toLocalInput(assignment.availableAt)} />
            </div>
            <div>
              <Label htmlFor={`due-${assignment.id}`}>Due date</Label>
              <Input id={`due-${assignment.id}`} name="dueAt" type="datetime-local" defaultValue={toLocalInput(assignment.dueAt)} />
            </div>
            <Button type="submit" disabled={pending} className="sm:col-span-2">{pending ? "Saving…" : "Save dates"}</Button>
          </form>
        ) : (
          <p className="mt-2 text-body-sm text-on-surface-variant">Due {assignment.dueAt ? new Date(assignment.dueAt).toLocaleString() : "any time"}</p>
        )}
        {message ? <p role="status" className="mt-2 text-body-sm text-on-surface-variant">{message}</p> : null}
      </GlassCard>
      <ConfirmationDialog
        open={confirmCancel}
        title="Cancel this assignment?"
        description="Students who have not completed it will lose access. Completed work and grading records are preserved."
        confirmLabel="Cancel assignment"
        destructive
        pending={pending}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={cancel}
      />
    </>
  );
}

function toLocalInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
