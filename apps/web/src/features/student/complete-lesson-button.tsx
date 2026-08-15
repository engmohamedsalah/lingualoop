"use client";

import { useState, useTransition } from "react";
import { Button } from "@lingualoop/ui";
import { completeLessonAction } from "./lesson-actions";

export function CompleteLessonButton({ deliveryId, completed }: { deliveryId: string; completed: boolean }) {
  const [done, setDone] = useState(completed);
  const [message, setMessage] = useState(completed ? "Lesson completed." : "");
  const [pending, startTransition] = useTransition();

  function complete() {
    startTransition(async () => {
      try {
        const result = await completeLessonAction(deliveryId);
        setMessage(result.message);
        if (result.ok) setDone(true);
      } catch {
        setMessage("Could not update the lesson. Try again.");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" onClick={complete} disabled={pending || done}>
        {pending ? "Updating…" : done ? "Completed ✓" : "Mark lesson complete"}
      </Button>
      {message ? <p role="status" className="text-body-sm text-on-surface-variant">{message}</p> : null}
    </div>
  );
}
