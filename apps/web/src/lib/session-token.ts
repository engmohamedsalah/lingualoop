/**
 * Session tokens: `payload.hmac` where payload is base64url(JSON).
 * Uses Web Crypto (HMAC-SHA256) so it works in both Node server components
 * and the edge middleware.
 */

const COOKIE_NAME = "ll_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export interface SessionPayload {
  uid: string;
  exp: number;
}

async function secretKey(): Promise<CryptoKey> {
  const secret = process.env.SESSION_SECRET ?? "dev-secret-change-me-0123456789abcdef";
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signToken(payload: SessionPayload): Promise<string> {
  const body = btoa(JSON.stringify(payload)).replace(/=+$/, "");
  const sig = await signBody(body);
  return `${body}.${sig}`;
}

async function signBody(body: string): Promise<string> {
  const key = await secretKey();
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return btoa(String.fromCharCode(...new Uint8Array(sigBuf))).replace(/=+$/, "");
}

export async function verifyToken(token: string): Promise<SessionPayload | null> {
  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const key = await secretKey();
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      new Uint8Array([...atob(sig)].map((c) => c.charCodeAt(0))),
      new TextEncoder().encode(body),
    );
    if (!valid) return null;
    const payload = JSON.parse(atob(body)) as SessionPayload;
    if (typeof payload.uid !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function newSessionPayload(uid: string): SessionPayload {
  return { uid, exp: Date.now() + SESSION_TTL_MS };
}

export { COOKIE_NAME };
