import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";

export default async function AdminAiUsagePage() {
  await requireSystemAdmin();
  const [summary, byStatus] = await Promise.all([
    prisma.aiJobLog.aggregate({ _sum: { tokensIn: true, tokensOut: true, costUsd: true }, _avg: { latencyMs: true }, _count: true }),
    prisma.aiJobLog.groupBy({ by: ["status"], _count: true, _sum: { costUsd: true } }),
  ]);
  return <div className="flex flex-col gap-6"><header><Link href="/admin/operations" className="text-sm font-semibold text-primary">← Operations</Link><h1 className="mt-2 text-headline-md">AI usage</h1><p className="text-sm text-on-surface-variant">System-wide operational totals. Prompts, learner text, and answers are not displayed.</p></header><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Jobs", summary._count], ["Input tokens", summary._sum.tokensIn ?? 0], ["Output tokens", summary._sum.tokensOut ?? 0], ["Cost (USD)", (summary._sum.costUsd ?? 0).toFixed(4)]].map(([label, value]) => <GlassCard key={label} className="p-5 text-center"><strong className="text-title-lg text-primary">{value}</strong><p className="text-sm text-on-surface-variant">{label}</p></GlassCard>)}</div><GlassCard className="p-6"><h2 className="text-title-sm">Job status</h2><ul className="mt-3 space-y-2">{byStatus.map((row) => <li key={row.status}>{row.status}: {row._count} jobs · ${(row._sum.costUsd ?? 0).toFixed(4)}</li>)}</ul><p className="mt-3 text-sm text-on-surface-variant">Average latency: {Math.round(summary._avg.latencyMs ?? 0)} ms</p></GlassCard></div>;
}
