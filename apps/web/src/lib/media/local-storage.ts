import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { MediaStorage, StoredMedia } from "./storage";

const extensions: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
};

function detectedMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "audio/webm";
  if (bytes.length >= 4 && String.fromCharCode(...bytes.slice(0, 4)) === "OggS") return "audio/ogg";
  if (bytes.length >= 8 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp") return "audio/mp4";
  if (bytes.length >= 3 && String.fromCharCode(...bytes.slice(0, 3)) === "ID3") return "audio/mpeg";
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) return "audio/mpeg";
  return null;
}

export class LocalMediaStorage implements MediaStorage {
  readonly root: string;
  readonly maxBytes: number;

  constructor(root: string, maxBytes = 8 * 1024 * 1024) {
    this.root = path.resolve(root);
    this.maxBytes = maxBytes;
  }

  async put(input: { ownerId: string; bytes: Uint8Array; mimeType: string; purpose: "speaking_attempt" }): Promise<StoredMedia> {
    if (!/^[a-zA-Z0-9_-]{2,100}$/.test(input.ownerId)) throw new Error("Invalid media owner.");
    if (input.bytes.byteLength === 0 || input.bytes.byteLength > this.maxBytes) throw new Error("Audio file is empty or too large.");
    const normalizedMime = input.mimeType.split(";", 1)[0]?.toLowerCase() ?? "";
    const detected = detectedMime(input.bytes);
    if (!detected || detected !== normalizedMime || !extensions[detected]) throw new Error("Audio file type does not match its content.");
    const id = randomUUID();
    const storageKey = `${input.ownerId}/${input.purpose}/${id}.${extensions[detected]}`;
    const target = this.resolveOwnedPath(input.ownerId, storageKey);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, input.bytes, { flag: "wx" });
    return {
      id,
      storageKey,
      mimeType: detected,
      byteLength: input.bytes.byteLength,
      checksum: createHash("sha256").update(input.bytes).digest("hex"),
    };
  }

  async getAuthorized(input: { ownerId: string; storageKey: string }): Promise<Uint8Array | null> {
    let target: string;
    try {
      target = this.resolveOwnedPath(input.ownerId, input.storageKey);
    } catch {
      return null;
    }
    try {
      return new Uint8Array(await readFile(target));
    } catch {
      return null;
    }
  }

  async delete(input: { ownerId: string; storageKey: string }): Promise<void> {
    const target = this.resolveOwnedPath(input.ownerId, input.storageKey);
    try {
      await unlink(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  private resolveOwnedPath(ownerId: string, storageKey: string): string {
    if (!/^[a-zA-Z0-9_-]{2,100}$/.test(ownerId) || !storageKey.startsWith(`${ownerId}/`)) throw new Error("Media owner does not match storage key.");
    const target = path.resolve(this.root, storageKey);
    if (!target.startsWith(`${this.root}${path.sep}`)) throw new Error("Media path escapes its storage root.");
    return target;
  }
}
