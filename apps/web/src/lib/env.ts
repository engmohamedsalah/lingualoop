import { z } from "zod";

const envSchema = z.object({
  SESSION_SECRET: z.string().min(16).default("dev-secret-change-me-0123456789abcdef"),
  DATABASE_URL: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().optional(),
});

export const env = envSchema.parse({
  SESSION_SECRET: process.env.SESSION_SECRET,
  DATABASE_URL: process.env.DATABASE_URL ?? "file:./lingualoop.db",
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
});
