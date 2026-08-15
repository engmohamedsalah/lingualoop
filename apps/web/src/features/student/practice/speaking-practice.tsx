"use client";

import Link from "next/link";
import { Button, GlassCard, Label, Textarea } from "@lingualoop/ui";
import { useEffect, useRef, useState, useTransition } from "react";
import { submitSpeakingAction } from "./extended-actions";

function attemptId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `speaking_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function SpeakingPractice({ cardId, prompt, consent }: { cardId: string; prompt: string; consent: boolean }) {
  const [id] = useState(attemptId);
  const [transcript, setTranscript] = useState("");
  const [recording, setRecording] = useState(false);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ score: number; cefr: string; feedback: string; suggestions: string[]; limitation?: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const recorder = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    if (!audio) { setAudioUrl(null); return; }
    const url = URL.createObjectURL(audio);
    setAudioUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [audio]);

  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const nextRecorder = new MediaRecorder(stream);
      nextRecorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      nextRecorder.onstop = () => {
        setAudio(new Blob(chunks, { type: nextRecorder.mimeType || "audio/webm" }));
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
      };
      recorder.current = nextRecorder;
      nextRecorder.start();
      setRecording(true);
    } catch {
      setError("Microphone access is unavailable. You can still submit an editable transcript without audio.");
    }
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("attemptId", id);
      formData.set("cardId", cardId);
      formData.set("prompt", prompt);
      formData.set("transcript", transcript);
      if (audio) formData.set("audio", new File([audio], `speaking.${audio.type.includes("ogg") ? "ogg" : "webm"}`, { type: audio.type }));
      try {
        const result = await submitSpeakingAction(formData);
        if (!result.ok) { setError(result.error); return; }
        setFeedback(result.result.feedback);
      } catch {
        setError("Submission failed. Your transcript and recording are still available; try again.");
      }
    });
  }

  if (!consent) return <GlassCard className="p-8 text-center"><h1 className="text-title-lg">Speaking consent is off</h1><p className="mt-2 text-body-sm text-on-surface-variant">LinguaLoop will not accept or store a recording until you explicitly opt in.</p><Link href="/app/settings" className="mt-4 inline-block font-semibold text-primary hover:underline">Review privacy settings →</Link></GlassCard>;

  return <div className="flex flex-col gap-5"><GlassCard className="p-6"><p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Speaking prompt</p><h1 className="mt-2 text-title-lg">{prompt}</h1></GlassCard><div className="flex flex-wrap items-center gap-3">{recording ? <Button type="button" variant="danger" onClick={() => recorder.current?.stop()}>Stop recording</Button> : <Button type="button" onClick={() => void startRecording()} disabled={pending || Boolean(feedback)}>Record answer</Button>}{audioUrl ? <audio controls src={audioUrl} aria-label="Speaking recording preview" /> : null}{audio ? <Button type="button" variant="ghost" onClick={() => setAudio(null)} disabled={pending || Boolean(feedback)}>Delete recording</Button> : null}</div><div><Label htmlFor="speaking-transcript">Editable transcript</Label><Textarea id="speaking-transcript" rows={8} value={transcript} onChange={(event) => setTranscript(event.target.value)} disabled={Boolean(feedback)} placeholder="Type or correct what you said. Fallback scoring uses this transcript." /></div><Button type="button" onClick={submit} disabled={pending || transcript.trim().length < 20 || Boolean(feedback)}>{pending ? "Saving…" : "Submit speaking practice"}</Button>{error ? <p role="alert" className="rounded-xl bg-error/10 p-3 text-body-sm text-error">{error}</p> : null}{feedback ? <GlassCard className="p-6"><h2 className="text-title-sm">Transcript-based feedback</h2><p role="status" className="mt-3">CEFR {feedback.cefr} · {feedback.score}/5 — {feedback.feedback}</p>{feedback.limitation ? <p className="mt-3 text-body-sm text-on-surface-variant">{feedback.limitation}</p> : null}<ul className="mt-3 list-disc space-y-1 pl-5 text-body-sm">{feedback.suggestions.map((item) => <li key={item}>{item}</li>)}</ul></GlassCard> : null}</div>;
}
