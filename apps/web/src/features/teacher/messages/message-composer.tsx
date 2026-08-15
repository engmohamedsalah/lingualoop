"use client";

import { Button, Textarea } from "@lingualoop/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendMessageAction } from "./actions";

const newId = () => typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `message_${Date.now()}_${Math.random().toString(36).slice(2)}`;

export function MessageComposer({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [clientMessageId, setClientMessageId] = useState(newId);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await sendMessageAction({ conversationId, clientMessageId, body });
        if (!result.ok) { setError(result.error); return; }
        setBody("");
        setClientMessageId(newId());
        router.refresh();
      } catch { setError("Message was not sent. Your draft is still here; try again."); }
    });
  }
  return <div className="border-t border-outline-variant/30 pt-4"><label htmlFor="message-body" className="sr-only">Message</label><Textarea id="message-body" rows={4} value={body} onChange={(event) => setBody(event.target.value)} onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter") submit(); }} placeholder="Write a message…" />{error ? <p role="alert" className="mt-2 text-body-sm text-error">{error}</p> : null}<div className="mt-3 flex items-center justify-between"><p className="text-[11px] text-on-surface-variant">Ctrl/⌘ + Enter to send · {body.length}/5000</p><Button type="button" disabled={pending || !body.trim()} onClick={submit}>{pending ? "Sending…" : "Send"}</Button></div></div>;
}
