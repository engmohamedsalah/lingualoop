import { z } from "zod";
import type { Skill } from "@lingualoop/types";

type DecodeResult<T> = { ok: true; value: T } | { ok: false; value: T };

const skillsSchema = z.array(z.enum(["Reading", "Listening", "Writing", "Speaking"])).max(4);
const itemFieldsSchema = z.record(z.string(), z.string());
const questionOptionsSchema = z.array(z.string().trim().min(1).max(500)).max(20);

function decode<T>(raw: string, schema: z.ZodType<T>, fallback: T): DecodeResult<T> {
  try {
    const parsed = schema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, value: fallback };
  } catch {
    return { ok: false, value: fallback };
  }
}

export function decodeSkills(raw: string): DecodeResult<Skill[]> {
  return decode(raw, skillsSchema, []);
}

export function decodeItemFields(raw: string): DecodeResult<Record<string, string>> {
  return decode(raw, itemFieldsSchema, {});
}

export function decodeQuestionOptions(raw: string): DecodeResult<string[]> {
  return decode(raw, questionOptionsSchema, []);
}
