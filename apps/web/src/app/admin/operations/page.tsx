import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import { requireSystemAdmin } from "@/lib/auth";

export default async function AdminOperationsPage() {
  await requireSystemAdmin();
  const entries = [
    { label: "Audit trail", description: "Review safe, append-only system and school activity.", href: "/admin/audit" },
    { label: "AI usage", description: "Monitor job volume, tokens, cost, status, and latency.", href: "/admin/ai-usage" },
    ...(process.env.NODE_ENV !== "production" ? [{ label: "Development outbox", description: "Inspect local verification, recovery, and invitation email delivery.", href: "/admin/development-outbox" }] : []),
  ];
  return <div className="flex flex-col gap-6"><header><p className="text-label-caps font-semibold uppercase tracking-wider text-primary">System administration</p><h1 className="mt-2 text-headline-md">Operations</h1><p className="mt-2 text-sm text-on-surface-variant">System-level support and operational evidence without exposing private learner content.</p></header><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{entries.map((entry) => <Link key={entry.href} href={entry.href}><GlassCard className="h-full p-6 transition-transform hover:-translate-y-0.5"><h2 className="text-title-sm">{entry.label}</h2><p className="mt-2 text-sm text-on-surface-variant">{entry.description}</p><span className="mt-5 inline-block text-sm font-semibold text-primary">Open →</span></GlassCard></Link>)}</div></div>;
}
