/**
 * Session tokens: `payload.hmac` where payload is base64url(JSON).
 * Uses Web Crypto (HMAC-SHA256) so it works in both Node server components
 * and the edge middleware.
 */

import { resolveSessionSecret } from "./session-secret";

const COOKIE_NAME = "ll_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export interface SessionClaimsV1 {
  uid: string;
  exp: number;
}

export interface SessionClaimsV2 {
  version: 2;
  userId: string;
  membershipId: string | null;
  expiresAt: number;
}

export type SessionPayload = SessionClaimsV1 | SessionClaimsV2;

async function secretKey(): Promise<CryptoKey> {
  const secret = resolveSessionSecret();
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
    const payload = JSON.parse(atob(body)) as unknown;
    if (!payload || typeof payload !== "object") return null;

    if (
      "version" in payload &&
      payload.version === 2 &&
      "userId" in payload &&
      typeof payload.userId === "string" &&
      "membershipId" in payload &&
      (typeof payload.membershipId === "string" || payload.membershipId === null) &&
      "expiresAt" in payload &&
      typeof payload.expiresAt === "number"
    ) {
      if (payload.expiresAt < Date.now()) return null;
      return payload as SessionClaimsV2;
    }

    if (
      "uid" in payload &&
      typeof payload.uid === "string" &&
      "exp" in payload &&
      typeof payload.exp === "number"
    ) {
      if (payload.exp < Date.now()) return null;
      return payload as SessionClaimsV1;
    }

    return null;
  } catch {
    return null;
  }
}

export function newSessionClaims(userId: string, membershipId: string | null): SessionClaimsV2 {
  return { version: 2, userId, membershipId, expiresAt: Date.now() + SESSION_TTL_MS };
}

export { COOKIE_NAME };
