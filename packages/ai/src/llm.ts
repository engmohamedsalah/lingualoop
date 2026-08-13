/**
 * Minimal Claude client. Returns null when no ANTHROPIC_API_KEY is set so every
 * job can degrade to its deterministic fallback. Never throws for config issues.
 */

export interface LlmResult {
  content: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
}

export type ClaudeOutcome = LlmResult | { error: string };

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5";

export function isLlmEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/**
 * Calls the Claude Messages API. On any failure returns { error: reason } so
 * callers can log why they fell back (no key, network, HTTP status, empty body).
 */
export async function callClaude(options: {
  system: string;
  input: string;
  maxTokens?: number;
}): Promise<ClaudeOutcome> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { error: "no_api_key" };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: options.maxTokens ?? 2048,
        system: options.system,
        messages: [{ role: "user", content: options.input }],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return { error: `http_${res.status}` };
    const data = (await res.json()) as {
      content: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = data.content
      .filter((b) => b.type === "text" && b.text)
      .map((b) => b.text as string)
      .join("\n");
    if (!text) return { error: "empty_response" };

    return {
      content: text,
      model: MODEL,
      tokensIn: data.usage?.input_tokens ?? 0,
      tokensOut: data.usage?.output_tokens ?? 0,
    };
  } catch {
    return { error: "network_error" };
  }
}

/** Extracts the first fenced or bare JSON object from an LLM response. */
export function extractJson<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? (fenced[1] ?? "") : text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
