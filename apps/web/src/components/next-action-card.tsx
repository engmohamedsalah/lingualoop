import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";

export function NextActionCard({
  eyebrow,
  title,
  description,
  href,
  actionLabel,
}: {
  eyebrow: string;
  title: string;
  description: string;
  href: string;
  actionLabel: string;
}) {
  return (
    <GlassCard className="overflow-hidden border-l-4 border-l-primary">
      <div className="grid gap-5 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>
          <h2 className="mt-2 text-title-sm">{title}</h2>
          <p className="mt-1 text-body-sm text-on-surface-variant">{description}</p>
        </div>
        <Link href={href} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop">
          {actionLabel}
        </Link>
      </div>
    </GlassCard>
  );
}
