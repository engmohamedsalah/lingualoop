import "server-only";
import { prisma } from "@lingualoop/db";
import type { AiDeps, AiLogEntry } from "@lingualoop/ai";

/** Persists every AI job to AiJobLog so cost/behaviour is observable. */
export const aiDeps: AiDeps = {
  log: async (entry: AiLogEntry) => {
    await prisma.aiJobLog.create({
      data: {
        type: entry.type,
        status: entry.status,
        inputRef: entry.inputRef ?? "",
        model: entry.model ?? "",
        tokensIn: entry.tokensIn ?? 0,
        tokensOut: entry.tokensOut ?? 0,
        costUsd: ((entry.tokensIn ?? 0) * 3 + (entry.tokensOut ?? 0) * 15) / 1_000_000,
        latencyMs: entry.latencyMs ?? 0,
        error: entry.error ?? "",
      },
    });
  },
};
