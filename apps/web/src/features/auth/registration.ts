import { z } from "zod";

const publicRegistrationSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
});

export type PublicRegistrationInput = z.infer<typeof publicRegistrationSchema>;

export const PUBLIC_REGISTRATION_ROLE = "learner" as const;

export function safeInternalReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  if (/\p{Cc}/u.test(value)) return null;

  try {
    const parsed = new URL(value, "http://lingualoop.local");
    if (parsed.origin !== "http://lingualoop.local") return null;
    for (const nestedValue of parsed.searchParams.values()) {
      if (nestedValue.includes("://") || nestedValue.startsWith("//") || nestedValue.includes("\\")) return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function parsePublicRegistration(formData: FormData): PublicRegistrationInput | null {
  const parsed = publicRegistrationSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  return parsed.success ? parsed.data : null;
}
