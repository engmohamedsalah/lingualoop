import type {
  ExerciseQuestion,
  NewLearningItemInput,
  ParsedNotesResult,
  TeacherPrepSuggestion,
  WritingGrade,
} from "@lingualoop/types";
import { ASPECT_FIELDS, ASPECT_HINTS } from "@lingualoop/types";
import { callClaude, extractJson, isLlmEnabled } from "./llm";
import {
  generateExerciseFallback,
  gradeWritingFallback,
  parseNotesFallback,
  suggestLessonContentFallback,
} from "./fallbacks";

export type AiJobKind =
  | "parse_notes"
  | "generate_exercise"
  | "grade_writing"
  | "grade_speaking"
  | "teacher_prep";

export interface AiLogEntry {
  type: AiJobKind;
  status: "ok" | "fallback" | "error";
  inputRef?: string;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs?: number;
  error?: string;
}

export interface AiDeps {
  log?: (entry: AiLogEntry) => void | Promise<void>;
}

const STRICT = "Respond ONLY with valid JSON. No markdown fences, no commentary.";

function aspectFieldSpecs(): string {
  return (Object.keys(ASPECT_FIELDS) as Array<keyof typeof ASPECT_FIELDS>)
    .map((a) => `${a}: ${ASPECT_FIELDS[a].map((f) => `${f.id} (${f.label})`).join(", ")}`)
    .join("\n");
}

function timed<T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = Date.now();
  return fn().then((value) => ({ value, ms: Date.now() - start }));
}

export async function parseNotes(deps: AiDeps, rawNotes: string): Promise<{ result: ParsedNotesResult; used: "llm" | "fallback" }> {
  const entry: AiLogEntry = { type: "parse_notes", status: "fallback", inputRef: rawNotes.slice(0, 80) };
  try {
    const { value, ms } = await timed(async () => {
      if (!isLlmEnabled()) return null;
      const system =
        "You extract English language learning items from a learner's raw lesson notes. " +
        `Valid aspects and their field ids:\n${aspectFieldSpecs()}\n` +
        'Return JSON: {"items":[{"aspect":"Vocabulary","fields":{"f1":"cashless","f2":"meaning","f3":"example"},"cefrLevel":"B1","skill":"Reading"}]}. ' +
        "At most 8 items. Only use field ids that exist for the aspect. " + STRICT;
      const llm = await callClaude({ system, input: rawNotes, maxTokens: 1500 });
      if (!llm || "error" in llm) {
        if (llm && "error" in llm) entry.error = llm.error;
        return null;
      }
      const parsed = extractJson<ParsedNotesResult>(llm.content);
      if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
      entry.model = llm.model;
      entry.tokensIn = llm.tokensIn;
      entry.tokensOut = llm.tokensOut;
      entry.status = "ok";
      return { items: parsed.items.slice(0, 8) };
    });
    entry.latencyMs = ms;
    if (value) return { result: value, used: "llm" };
    const fallback = parseNotesFallback(rawNotes);
    return { result: fallback, used: "fallback" };
  } finally {
    await deps.log?.(entry);
  }
}

export async function generateExercise(
  deps: AiDeps,
  item: NewLearningItemInput,
): Promise<{ result: ExerciseQuestion; used: "llm" | "fallback" }> {
  const entry: AiLogEntry = { type: "generate_exercise", status: "fallback", inputRef: item.fields.f1?.slice(0, 60) };
  try {
    const { value, ms } = await timed(async () => {
      if (!isLlmEnabled()) return null;
      const system =
        "You generate one English practice question from a learning item. Types: mcq, gapFill, reading, writing, listening. " +
        'Return JSON: {"type":"mcq","skill":"Reading","cefrLevel":"B1","prompt":"...","options":["a","b","c","d"],"answer":"a","points":1}. ' +
        "For gapFill answer is the missing word; for writing include a rubric in answer. " + STRICT;
      const llm = await callClaude({ system, input: JSON.stringify(item), maxTokens: 800 });
      if (!llm || "error" in llm) {
        if (llm && "error" in llm) entry.error = llm.error;
        return null;
      }
      const parsed = extractJson<ExerciseQuestion>(llm.content);
      if (!parsed || !parsed.prompt || !parsed.answer) return null;
      entry.model = llm.model;
      entry.tokensIn = llm.tokensIn;
      entry.tokensOut = llm.tokensOut;
      entry.status = "ok";
      return parsed;
    });
    entry.latencyMs = ms;
    if (value) return { result: value, used: "llm" };
    return { result: generateExerciseFallback(item), used: "fallback" };
  } finally {
    await deps.log?.(entry);
  }
}

export async function gradeWriting(
  deps: AiDeps,
  prompt: string,
  response: string,
): Promise<{ result: WritingGrade; used: "llm" | "fallback" }> {
  const entry: AiLogEntry = { type: "grade_writing", status: "fallback", inputRef: response.slice(0, 80) };
  try {
    const { value, ms } = await timed(async () => {
      if (!isLlmEnabled()) return null;
      const system =
        "You are an IELTS/CEFR writing examiner. Grade the response against the official rubric (task response, coherence, lexical resource, grammar). " +
        'Return JSON: {"cefr":"B1","band":5.5,"criteria":{"Task response":3,"Coherence":2,"Lexical resource":3,"Grammar":2},"feedback":"...","corrections":["..."]}. ' +
        "Bands are ESTIMATES, never official scores. " + STRICT;
      const llm = await callClaude({ system, input: `PROMPT:\n${prompt}\n\nRESPONSE:\n${response}`, maxTokens: 1200 });
      if (!llm || "error" in llm) {
        if (llm && "error" in llm) entry.error = llm.error;
        return null;
      }
      const parsed = extractJson<WritingGrade>(llm.content);
      if (!parsed || typeof parsed.band !== "number") return null;
      entry.model = llm.model;
      entry.tokensIn = llm.tokensIn;
      entry.tokensOut = llm.tokensOut;
      entry.status = "ok";
      return parsed;
    });
    entry.latencyMs = ms;
    if (value) return { result: value, used: "llm" };
    return { result: gradeWritingFallback(prompt, response), used: "fallback" };
  } finally {
    await deps.log?.(entry);
  }
}

export async function suggestLessonContent(
  deps: AiDeps,
  topic: string,
): Promise<{ result: TeacherPrepSuggestion; used: "llm" | "fallback" }> {
  const entry: AiLogEntry = { type: "teacher_prep", status: "fallback", inputRef: topic.slice(0, 80) };
  try {
    const { value, ms } = await timed(async () => {
      if (!isLlmEnabled()) return null;
      const system =
        "You help an English teacher prepare a lesson from a topic. " +
        `Valid aspects and field ids:\n${aspectFieldSpecs()}\n` +
        'Return JSON: {"title":"...","objective":"...","items":[{"aspect":"Vocabulary","fields":{"f1":"word","f2":"meaning","f3":"example"},"cefrLevel":"B1","skill":"Reading"}],"quizTitle":"...","quizQuestions":[{"type":"mcq","skill":"Reading","cefrLevel":"B1","prompt":"...","options":["a","b","c","d"],"answer":"a","points":1}]}. ' +
        "6-10 items, 2-3 quiz questions. " + STRICT;
      const llm = await callClaude({ system, input: `Topic: ${topic}`, maxTokens: 1800 });
      if (!llm || "error" in llm) {
        if (llm && "error" in llm) entry.error = llm.error;
        return null;
      }
      const parsed = extractJson<TeacherPrepSuggestion>(llm.content);
      if (!parsed || !parsed.title || !Array.isArray(parsed.items)) return null;
      entry.model = llm.model;
      entry.tokensIn = llm.tokensIn;
      entry.tokensOut = llm.tokensOut;
      entry.status = "ok";
      return parsed;
    });
    entry.latencyMs = ms;
    if (value) return { result: value, used: "llm" };
    return { result: suggestLessonContentFallback(topic), used: "fallback" };
  } finally {
    await deps.log?.(entry);
  }
}
