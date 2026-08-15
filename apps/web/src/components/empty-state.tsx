import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";

export function EmptyState({
  title,
  description,
  href,
  actionLabel,
}: {
  title: string;
  description: string;
  href?: string;
  actionLabel?: string;
}) {
  return (
    <GlassCard className="p-8 text-center">
      <h2 className="text-title-sm">{title}</h2>
      <p className="mx-auto mt-2 max-w-lg text-body-sm text-on-surface-variant">{description}</p>
      {href && actionLabel ? (
        <Link href={href} className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-surface-container px-4 py-2.5 text-label-caps font-semibold text-primary hover:bg-surface-container-high">
          {actionLabel}
        </Link>
      ) : null}
    </GlassCard>
  );
}
