export interface StoredMedia {
  id: string;
  storageKey: string;
  mimeType: string;
  byteLength: number;
  checksum: string;
}

export interface MediaStorage {
  put(input: { ownerId: string; bytes: Uint8Array; mimeType: string; purpose: "speaking_attempt" }): Promise<StoredMedia>;
  getAuthorized(input: { ownerId: string; storageKey: string }): Promise<Uint8Array | null>;
  delete(input: { ownerId: string; storageKey: string }): Promise<void>;
}
