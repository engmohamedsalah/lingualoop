import Link from "next/link";
import { notFound } from "next/navigation";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";

function safeVariables(raw: string): Array<[string, string]> {
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    return Object.entries(value).flatMap(([key, item]) => typeof item === "string" ? [[key, item.length > 240 ? `${item.slice(0, 237)}…` : item] as [string, string]] : []);
  } catch { return []; }
}

export default async function DevelopmentOutboxPage() {
  await requireSystemAdmin();
  if (process.env.NODE_ENV === "production") notFound();
  const rows = await prisma.emailOutbox.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return <div className="flex flex-col gap-6"><header><Link href="/admin" className="text-body-sm font-semibold text-primary">← Administration</Link><h1 className="mt-2 text-headline-md">Development email outbox</h1><p className="text-body-sm text-on-surface-variant">Local-only. This route returns 404 in production.</p></header><div className="grid gap-3">{rows.map((row) => <GlassCard key={row.id} className="p-5"><strong>{row.template}</strong><p className="text-body-sm text-on-surface-variant">{row.toEmail} · {row.status} · {row.createdAt.toLocaleString()}</p><dl className="mt-3 space-y-2 text-body-sm">{safeVariables(row.variablesJson).map(([key, value]) => <div key={key}><dt className="font-semibold">{key}</dt><dd className="break-all text-primary">{value}</dd></div>)}</dl></GlassCard>)}</div></div>;
}
