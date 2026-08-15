"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { createSession, requireUser } from "@/lib/auth";
import { roleDestination, selectClassMembership, type ClassMembershipDb } from "./service";

const selectionSchema = z.object({ membershipId: z.string().min(1).max(100) });

export async function selectClassMembershipAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const parsed = selectionSchema.safeParse({ membershipId: formData.get("membershipId") });
  if (!parsed.success) redirect("/choose-class?error=membership_unavailable");

  const result = await selectClassMembership(prisma as unknown as ClassMembershipDb, {
    userId: user.id,
    membershipId: parsed.data.membershipId,
  });
  if (!result.ok) redirect("/choose-class?error=membership_unavailable");

  await createSession(user.id, result.membership.membershipId);
  redirect(roleDestination(result.membership.role));
}
