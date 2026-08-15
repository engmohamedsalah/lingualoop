import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { LocalMediaStorage } from "./local-storage";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))); });

describe("local media storage", () => {
  it("stores detected WebM bytes and enforces owner-scoped reads", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "lingualoop-media-"));
    roots.push(root);
    const storage = new LocalMediaStorage(root);
    const bytes = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);
    const saved = await storage.put({ ownerId: "learner-1", bytes, mimeType: "audio/webm", purpose: "speaking_attempt" });
    await expect(storage.getAuthorized({ ownerId: "learner-1", storageKey: saved.storageKey })).resolves.toEqual(bytes);
    await expect(storage.getAuthorized({ ownerId: "learner-2", storageKey: saved.storageKey })).resolves.toBeNull();
  });

  it("rejects spoofed MIME types, oversized files, and path-like owners", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "lingualoop-media-"));
    roots.push(root);
    const storage = new LocalMediaStorage(root, 8);
    await expect(storage.put({ ownerId: "../escape", bytes: Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]), mimeType: "audio/webm", purpose: "speaking_attempt" })).rejects.toThrow(/owner/i);
    await expect(storage.put({ ownerId: "learner-1", bytes: Uint8Array.from([1, 2, 3, 4]), mimeType: "audio/webm", purpose: "speaking_attempt" })).rejects.toThrow(/type/i);
    await expect(storage.put({ ownerId: "learner-1", bytes: Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5]), mimeType: "audio/webm", purpose: "speaking_attempt" })).rejects.toThrow(/large/i);
  });
});
