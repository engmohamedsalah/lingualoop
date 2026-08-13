import "server-only";
import { prisma } from "@lingualoop/db";
import type { AiDeps, AiLogEntry } from "@lingualoop/ai";

/** per-1M-token prices by model — keeps cost attribution honest across envs */
const MODEL_PRICES: Record<string, { in: number; out: number }> = {
  "claude-sonnet-4-5": { in: 3, out: 15 },
  "claude-opus-4-5": { in: 5, out: 25 },
};

function costUsd(entry: AiLogEntry): number {
  const p = MODEL_PRICES[entry.model ?? ""] ?? { in: 3, out: 15 };
  return ((entry.tokensIn ?? 0) * p.in + (entry.tokensOut ?? 0) * p.out) / 1_000_000;
}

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
        costUsd: costUsd(entry),
        latencyMs: entry.latencyMs ?? 0,
        error: entry.error ?? "",
      },
    });
  },
};
