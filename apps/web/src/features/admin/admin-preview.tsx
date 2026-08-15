import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import type { AdminPreviewView } from "./preview-service";

export function AdminPreview({ preview, returnHref }: { preview: AdminPreviewView; returnHref: string }) {
  return (
    <div className="flex flex-col gap-6">
      <div role="status" className="sticky top-[4.25rem] z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-tertiary/30 bg-tertiary-container px-5 py-4 shadow-md">
        <div>
          <p className="font-bold text-on-surface">Read-only preview</p>
          <p className="text-sm font-medium text-on-surface">You are viewing {preview.userName}&apos;s {preview.kind} perspective. No session or class access has changed.</p>
        </div>
        <Link href={returnHref} className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 py-2 text-sm font-bold text-primary shadow-sm">Exit preview</Link>
      </div>
      <header>
        <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">{preview.kind} perspective</p>
        <h1 className="mt-2 text-headline-md">{preview.userName}</h1>
        <p className="text-sm text-on-surface-variant">{preview.schoolName} · {preview.className}</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {preview.metrics.map((metric) => <GlassCard key={metric.label} className="p-5"><p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{metric.label}</p><p className="mt-1 text-2xl font-bold text-primary">{metric.value}</p></GlassCard>)}
      </div>
      <GlassCard className="p-6">
        <h2 className="text-title-sm">What this preview shows</h2>
        <p className="mt-2 text-sm text-on-surface-variant">Only safe class labels and aggregate counts. Private messages, notes, recordings, submissions, prompts, and answer keys are not loaded.</p>
      </GlassCard>
    </div>
  );
}
