import type { PrismaClient } from "@lingualoop/db";
import type { EmailService } from "./email-service";

export class DevelopmentOutboxEmailService implements EmailService {
  constructor(private readonly prisma: PrismaClient) {}

  async send(input: Parameters<EmailService["send"]>[0]): Promise<{ id: string }> {
    const row = await this.prisma.emailOutbox.create({
      data: {
        toEmail: input.to.toLowerCase(),
        template: input.template,
        variablesJson: JSON.stringify(input.variables),
        status: "queued",
      },
      select: { id: true },
    });
    return row;
  }
}
