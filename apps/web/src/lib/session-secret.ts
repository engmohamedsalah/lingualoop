export interface SessionSecretSource {
  NODE_ENV?: string;
  SESSION_SECRET?: string;
}

export const DEVELOPMENT_SECRET = "dev-secret-change-me-0123456789abcdef";

export function resolveSessionSecret(source: SessionSecretSource = process.env): string {
  const secret = source.SESSION_SECRET;

  if (source.NODE_ENV === "production") {
    if (!secret || secret.length < 32) {
      throw new Error("SESSION_SECRET must contain at least 32 characters in production.");
    }

    return secret;
  }

  return secret ?? DEVELOPMENT_SECRET;
}
