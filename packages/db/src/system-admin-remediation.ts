export interface LegacyAdminMembership {
  membershipId: string;
  userId: string;
  email: string;
}

export interface LegacyAdminRemediationPlan {
  autoRemoveMembershipIds: string[];
  unresolved: LegacyAdminMembership[];
}

export function planLegacyAdminRemediation(
  records: LegacyAdminMembership[],
  seedUserId: string | null,
): LegacyAdminRemediationPlan {
  return {
    autoRemoveMembershipIds: records
      .filter((record) => seedUserId !== null && record.userId === seedUserId)
      .map((record) => record.membershipId),
    unresolved: records.filter((record) => seedUserId === null || record.userId !== seedUserId),
  };
}
