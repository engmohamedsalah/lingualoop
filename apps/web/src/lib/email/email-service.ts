export type EmailTemplate = "verify_email" | "reset_password" | "class_invite";

export interface EmailService {
  send(input: { to: string; template: EmailTemplate; variables: Record<string, string> }): Promise<{ id: string }>;
}
