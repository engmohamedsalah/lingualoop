import { redirect } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { ClassChooser } from "@/features/class-context/class-chooser";
import { selectClassMembershipAction } from "@/features/class-context/actions";
import { listClassMemberships, type ClassMembershipDb } from "@/features/class-context/service";
import { requireUser } from "@/lib/auth";

export default async function ChooseClassPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser();
  const memberships = await listClassMemberships(prisma as unknown as ClassMembershipDb, user.id);
  const { error } = await searchParams;
  if (memberships.length === 0 && user.platformRole !== "system_admin") redirect("/join");

  return (
    <ClassChooser
      userName={user.name}
      platformRole={user.platformRole}
      memberships={memberships}
      error={error === "membership_unavailable"}
      action={selectClassMembershipAction}
    />
  );
}
