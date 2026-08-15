import Link from "next/link";
import { Button, GlassCard, Input, Select } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";

function safeMetadata(raw: string): string {
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const redacted = Object.fromEntries(Object.entries(value).filter(([key, item]) => !/password|token|recording|prompt|answer|message|note/i.test(key) && ["string", "number", "boolean"].includes(typeof item)));
    return JSON.stringify(redacted);
  } catch { return "{}"; }
}

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ action?: string; school?: string }> }) {
  await requireSystemAdmin();
  const params = await searchParams;
  const [events, schools] = await Promise.all([
    prisma.auditEvent.findMany({ where: { ...(params.school ? { orgId: params.school } : {}), ...(params.action ? { action: { contains: params.action.slice(0, 100) } } : {}) }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.organization.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const schoolNames = new Map(schools.map((school) => [school.id, school.name]));
  return <div className="flex flex-col gap-6"><header><Link href="/admin/operations" className="text-sm font-semibold text-primary">← Operations</Link><h1 className="mt-2 text-headline-md">Audit trail</h1><p className="text-sm text-on-surface-variant">Append-only identifiers and safe metadata. Secrets and learner content are excluded.</p></header><form className="grid gap-3 sm:grid-cols-[1fr_16rem_auto]"><Input name="action" defaultValue={params.action} placeholder="Filter action" /><Select name="school" defaultValue={params.school ?? ""} aria-label="Filter school"><option value="">All schools</option>{schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}</Select><Button type="submit" variant="soft">Filter</Button></form>{events.length === 0 ? <GlassCard className="p-8 text-center">No audit events match.</GlassCard> : <div className="grid gap-2">{events.map((event) => { const metadata = safeMetadata(event.metadataJson); return <GlassCard key={event.id} className="p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{event.action}</strong><time className="text-sm text-on-surface-variant">{event.createdAt.toLocaleString()}</time></div><p className="text-sm text-on-surface-variant">{event.entityType} · {event.entityId} · actor {event.actorId ?? "system"} · {event.orgId ? schoolNames.get(event.orgId) ?? event.orgId : "system-wide"}</p>{metadata !== "{}" ? <code className="mt-2 block overflow-auto rounded bg-surface-container p-2 text-[11px]">{metadata}</code> : null}</GlassCard>; })}</div>}</div>;
}
