export type ClassInviteDeliveryResult =
  | { kind: "development_copy_link"; acceptUrl: string }
  | { kind: "queued"; outboxId: string };

export interface ClassInviteDelivery {
  deliver(input: { inviteId: string; email: string | null; acceptUrl: string }): Promise<ClassInviteDeliveryResult>;
}

export function createDevelopmentClassInviteDelivery(): ClassInviteDelivery {
  return {
    async deliver(input) {
      return { kind: "development_copy_link", acceptUrl: input.acceptUrl };
    },
  };
}
