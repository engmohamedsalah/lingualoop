import { describe, expect, it } from "vitest";
import { extractJson } from "./llm";
import {
  generateExerciseFallback,
  gradeWritingFallback,
  parseNotesFallback,
  suggestLessonContentFallback,
} from "./fallbacks";

describe("extractJson", () => {
  it("extracts a fenced JSON object", () => {
    const out = extractJson<{ a: number }>('```json\n{"a": 1}\n```');
    expect(out).toEqual({ a: 1 });
  });

  it("extracts bare JSON", () => {
    const out = extractJson<{ b: string }>('prefix {"b": "x"} suffix');
    expect(out).toEqual({ b: "x" });
  });

  it("returns null for non-JSON", () => {
    expect(extractJson("hello world")).toBeNull();
  });
});

describe("parseNotesFallback", () => {
  it("detects grammar patterns and vocabulary", () => {
    const notes =
      'We studied present perfect: "I have lived here since 2010". The word "mitigation" appeared 3 times and "emissions" twice.';
    const { items } = parseNotesFallback(notes);
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((i) => i.aspect === "Grammar")).toBe(true);
    expect(items.some((i) => i.aspect === "Vocabulary" && i.fields.f1 === "mitigation")).toBe(true);
  });

  it("always returns at least one item", () => {
    const { items } = parseNotesFallback("a b c");
    expect(items.length).toBeGreaterThanOrEqual(1);
  });
});

describe("generateExerciseFallback", () => {
  it("builds an MCQ with the head word as the answer", () => {
    const item = {
      aspect: "Vocabulary" as const,
      fields: { f1: "cashless", f2: "without physical money", f3: "Shops are going cashless." },
      cefrLevel: "B1",
      skill: "Reading" as const,
    };
    const q = generateExerciseFallback(item);
    expect(q.type).toBe("mcq");
    expect(q.answer).toBe("cashless");
    expect(q.options).toContain("cashless");
    expect(q.prompt).toContain("without physical money");
  });

  it("builds a gap-fill for grammar items", () => {
    const item = {
      aspect: "Grammar" as const,
      fields: { f1: "Present perfect" },
      cefrLevel: "B1",
      skill: "Writing" as const,
    };
    const q = generateExerciseFallback(item);
    expect(q.type).toBe("gapFill");
    expect(q.answer).toBe("Present perfect");
  });
});

describe("gradeWritingFallback", () => {
  it("produces a band and criteria within range", () => {
    const g = gradeWritingFallback("Opinion essay", "Cars should be banned in cities because they pollute. People can use trains instead. This would improve air quality for everyone. " .repeat(8));
    expect(g.band).toBeGreaterThanOrEqual(2);
    expect(g.band).toBeLessThanOrEqual(8);
    expect(Object.keys(g.criteria).length).toBe(4);
    expect(g.feedback).toContain("Estimated");
  });
});

describe("suggestLessonContentFallback", () => {
  it("returns items, a quiz and a title for a topic", () => {
    const s = suggestLessonContentFallback("climate change");
    expect(s.title.length).toBeGreaterThan(0);
    expect(s.items.length).toBeGreaterThan(0);
    expect(s.quizQuestions.length).toBeGreaterThan(0);
    expect(s.items.some((i) => i.aspect === "Grammar")).toBe(true);
  });
});
