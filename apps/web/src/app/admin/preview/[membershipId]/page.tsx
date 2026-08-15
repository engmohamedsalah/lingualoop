import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";
import { AdminPreview } from "@/features/admin/admin-preview";
import { createPrismaAdminPreviewRepository, getAdminPreview } from "@/features/admin/preview-service";

export default async function AdminPreviewPage({ params, searchParams }: { params: Promise<{ membershipId: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const actor = await requireSystemAdmin();
  const [{ membershipId }, query] = await Promise.all([params, searchParams]);
  const result = await getAdminPreview(createPrismaAdminPreviewRepository(prisma), { membershipId, actorId: actor.id, now: new Date() });
  if (!result.ok) notFound();
  const returnHref = query.returnTo?.startsWith("/admin/") && !query.returnTo.startsWith("/admin/preview") ? query.returnTo : `/admin/users/${result.preview.userId}`;
  return <AdminPreview preview={result.preview} returnHref={returnHref} />;
}
