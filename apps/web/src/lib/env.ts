import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    SESSION_SECRET: z.string().optional(),
    CLASS_CODE_PEPPER: z.string().optional(),
    APP_URL: z.string().url().optional(),
    DATABASE_URL: z.string().min(1),
    ANTHROPIC_API_KEY: z.string().optional(),
    ANTHROPIC_MODEL: z.string().optional(),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === "production" && (!value.SESSION_SECRET || value.SESSION_SECRET.length < 32)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SESSION_SECRET"],
        message: "SESSION_SECRET must contain at least 32 characters in production.",
      });
    }
    if (value.NODE_ENV === "production" && (!value.CLASS_CODE_PEPPER || value.CLASS_CODE_PEPPER.length < 32)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CLASS_CODE_PEPPER"],
        message: "CLASS_CODE_PEPPER must contain at least 32 characters in production.",
      });
    }
    if (value.NODE_ENV === "production" && !value.APP_URL) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["APP_URL"],
        message: "APP_URL must be configured in production.",
      });
    }
  });

export const env = envSchema.parse({
  NODE_ENV: process.env.NODE_ENV,
  SESSION_SECRET: process.env.SESSION_SECRET,
  CLASS_CODE_PEPPER: process.env.CLASS_CODE_PEPPER,
  APP_URL: process.env.APP_URL,
  DATABASE_URL: process.env.DATABASE_URL ?? "file:./lingualoop.db",
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
});
